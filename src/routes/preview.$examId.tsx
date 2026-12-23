import { Link, useParams } from "react-router-dom";
import { useMemo, useState, useEffect, useRef } from "react";
import { useEsas } from "@/lib/esas/store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Printer, Search, Download, RefreshCw, FileText, Ban, UserCheck, Sparkles, Shuffle, Check, X, AlertTriangle, Building2, SlidersHorizontal } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { generateArrangement, seatLabel } from "@/lib/esas/allocator";
import { getContrastTextColor } from "@/lib/classColors";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";
import type { Invigilator } from "@/lib/esas/types";

const AVAILABLE_COLUMNS = [
  { id: "admissionNo", label: "AD" },
  { id: "name", label: "Name" },
  { id: "seatLabel", label: "Seat" },
  { id: "hallName", label: "Hall Name" },
  { id: "classNumber", label: "Class" },
  { id: "invigilator", label: "Invigilator" },
];

const formatSeatStudentName = (name: string) => {
  const normalized = name.trim().replace(/\s+/g, " ");
  if (normalized.length <= 14) return normalized;
  const [first, ...rest] = normalized.split(" ");
  if (!first || rest.length === 0) return normalized;
  return `${first.slice(0, 2).toUpperCase()}. ${rest.join(" ")}`;
};

export default function PreviewPage() {
  const { examId } = useParams<{ examId: string }>();
  const { exams, halls, students, loading, upsertExam, settings, invigilators, assignInvigilatorsToHall } = useEsas();
  const { profile } = useAuth();

  // Duty Planner Dialog states
  const [isDutyPlannerOpen, setIsDutyPlannerOpen] = useState(false);
  const [isAutoAssignOpen, setIsAutoAssignOpen] = useState(false);
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<string[]>([]);
  const [teacherSearch, setTeacherSearch] = useState("");
  const [teachersPerHall, setTeachersPerHall] = useState<number>(1);
  const [previewAssignments, setPreviewAssignments] = useState<Record<string, string[]>>({});
  const [isDownloadingMap, setIsDownloadingMap] = useState(false);
  const mapExportRef = useRef<HTMLDivElement>(null);

  if (loading) {
    return (
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        <Skeleton className="h-10 w-48 mb-6" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-96 rounded-xl" /><Skeleton className="h-96 rounded-xl" />
        </div>
      </div>
    );
  }

  const exam = exams.find((e) => e.id === examId);
  const [q, setQ] = useState("");
  
  // Unified Right-Side Hub State
  const [isHubOpen, setIsHubOpen] = useState(false);
  const [hubTab, setHubTab] = useState<"duties" | "export" | "map">("duties");

  const [exportDate, setExportDate] = useState("");
  const [exportSession, setExportSession] = useState("Morning");
  const [printMapDate, setPrintMapDate] = useState("");
  const [printMapSession, setPrintMapSession] = useState("Morning");

  const handleDateChange = (val: string) => {
    setExportDate(val);
    setPrintMapDate(val);
  };

  const handleSessionChange = (val: string) => {
    setExportSession(val);
    setPrintMapSession(val);
  };

  const [selectedColumns, setSelectedColumns] = useState<string[]>(["admissionNo", "name", "seatLabel", "hallName", "classNumber"]);
  const [exportMode, setExportMode] = useState<"hall" | "class" | "summary-hall" | "summary-per-hall">("class");
  const printLayout = true;
  const [highlightedClassHall, setHighlightedClassHall] = useState<{ hallId: string; classNumber: string } | null>(null);

  const studentsById = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const usedHalls = useMemo(() => {
    if (!exam) return [];
    const arrangementHallIds = new Set(exam.arrangement?.seats.map((s) => s.hallId));
    if (arrangementHallIds.size > 0) {
      return halls.filter((h) => arrangementHallIds.has(h.id));
    }
    if (exam.hallIds && exam.hallIds.length > 0) {
      return halls.filter((h) => exam.hallIds.includes(h.id));
    }
    return halls;
  }, [halls, exam]);

  const examClassesWithColors = useMemo(() => {
    if (!exam?.arrangement?.seats) return [];
    const set = new Set<string>();
    exam.arrangement.seats.forEach((s) => {
      if (s.studentId) {
        const st = studentsById.get(s.studentId);
        if (st?.classNumber) set.add(st.classNumber);
      }
    });
    const list = Array.from(set)
      .map((cls) => ({
        cls,
        color: settings?.classColors?.[cls] || null,
      }))
      .filter((x) => Boolean(x.color));
    list.sort((a, b) => a.cls.localeCompare(b.cls, undefined, { numeric: true }));
    return list;
  }, [exam?.arrangement?.seats, studentsById, settings?.classColors]);

  useEffect(() => {
    if (exam) {
      const initialDate = exam.date || new Date().toISOString().split("T")[0];
      const initialSession = exam.session && exam.session.toLowerCase().includes("afternoon") ? "Afternoon" : "Morning";
      setExportDate(initialDate);
      setPrintMapDate(initialDate);
      setExportSession(initialSession);
      setPrintMapSession(initialSession);
    }
  }, [exam?.id, exam?.date, exam?.session]);

  // Duty counts lookup: invigilatorId -> number of exam halls assigned across all exams
  const dutyCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    invigilators.forEach((inv) => (counts[inv.id] = 0));
    exams.forEach((ex) => {
      if (ex.invigilatorAssignments) {
        Object.values(ex.invigilatorAssignments).forEach((invIds) => {
          invIds.forEach((id) => {
            counts[id] = (counts[id] || 0) + 1;
          });
        });
      }
    });
    return counts;
  }, [invigilators, exams]);

  // Check scheduling conflicts ONLY within the same exam
  const conflictsByInvigilator = useMemo(() => {
    if (!exam || !exam.invigilatorAssignments) return new Map<string, Array<{ examName: string; hallName: string }>>();
    const invMap = new Map<string, Array<{ examName: string; hallName: string }>>();

    Object.entries(exam.invigilatorAssignments).forEach(([hId, invIds]) => {
      const hallName = halls.find((h) => h.id === hId)?.name || "Hall";
      invIds.forEach((invId) => {
        if (!invMap.has(invId)) invMap.set(invId, []);
        invMap.get(invId)!.push({ examName: exam.name, hallName });
      });
    });

    return invMap;
  }, [exam, halls]);

  const getConflictWarning = (invigilatorId: string) => {
    const occurrences = conflictsByInvigilator.get(invigilatorId);
    if (!occurrences || occurrences.length <= 1) return null;
    return occurrences;
  };

  const handleAssignTeacher = (hallId: string, invigilatorId: string) => {
    if (!exam) return;
    const currentList = exam.invigilatorAssignments?.[hallId] || [];
    if (currentList.includes(invigilatorId)) return;
    assignInvigilatorsToHall(exam.id, hallId, [...currentList, invigilatorId]);
    toast.success("Invigilator assigned to hall");
  };

  const handleRemoveTeacher = (hallId: string, invigilatorId: string) => {
    if (!exam) return;
    const currentList = exam.invigilatorAssignments?.[hallId] || [];
    const nextList = currentList.filter((id) => id !== invigilatorId);
    assignInvigilatorsToHall(exam.id, hallId, nextList);
    toast.info("Invigilator unassigned from hall");
  };

  const filteredTeachersForModal = useMemo(() => {
    if (!teacherSearch.trim()) return invigilators;
    const q = teacherSearch.toLowerCase();
    return invigilators.filter(
      (t) => t.name.toLowerCase().includes(q) || (t.designation && t.designation.toLowerCase().includes(q))
    );
  }, [invigilators, teacherSearch]);

  const shuffleAndAssign = (
    teacherIds: string[] = selectedTeacherIds,
    perHall: number = teachersPerHall
  ) => {
    if (!exam) return;
    const examHalls = usedHalls;
    if (examHalls.length === 0) return;

    if (teacherIds.length === 0) {
      setPreviewAssignments({});
      return;
    }

    const pool = [...teacherIds];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const result: Record<string, string[]> = {};
    let poolIdx = 0;

    examHalls.forEach((hall) => {
      const assigned: string[] = [];
      for (let k = 0; k < perHall; k++) {
        if (pool.length > 0) {
          const teacherId = pool[poolIdx % pool.length];
          if (!assigned.includes(teacherId)) {
            assigned.push(teacherId);
          }
          poolIdx++;
        }
      }
      result[hall.id] = assigned;
    });

    setPreviewAssignments(result);
  };

  const handleOpenAutoAssign = () => {
    if (!exam) return;
    const examHalls = usedHalls;
    if (examHalls.length === 0) {
      toast.error("This exam has no halls assigned.");
      return;
    }
    const activeIds = invigilators.filter((t) => t.active).map((t) => t.id);
    const initialPool = activeIds.length > 0 ? activeIds : invigilators.map((t) => t.id);

    if (initialPool.length === 0) {
      toast.error("No invigilators found. Add teachers in the Invigilators page first.");
      return;
    }

    setSelectedTeacherIds(initialPool);
    setTeachersPerHall(1);
    setTeacherSearch("");
    shuffleAndAssign(initialPool, 1);
    setIsAutoAssignOpen(true);
  };

  const handleApplyAutoAssign = () => {
    if (!exam) return;
    const examHalls = usedHalls;
    examHalls.forEach((hall) => {
      const assigned = previewAssignments[hall.id] || [];
      assignInvigilatorsToHall(exam.id, hall.id, assigned);
    });
    toast.success(`Successfully assigned invigilators to ${examHalls.length} halls!`);
    setIsAutoAssignOpen(false);
  };

  const handleQuickRandomize = () => {
    if (!exam) return;
    const examHalls = usedHalls;
    if (examHalls.length === 0) {
      toast.error("This exam has no halls.");
      return;
    }
    const activeTeachers = invigilators.filter((i) => i.active);
    const pool = activeTeachers.length > 0 ? activeTeachers : invigilators;
    if (pool.length === 0) {
      toast.error("No invigilators available. Please add teachers first.");
      return;
    }

    const shuffled = [...pool.map((t) => t.id)];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    examHalls.forEach((hall, idx) => {
      const teacherId = shuffled[idx % shuffled.length];
      assignInvigilatorsToHall(exam.id, hall.id, [teacherId]);
    });
    toast.success("Randomly refreshed invigilator assignments across all halls!");
  };

  const handleClearDuties = () => {
    if (!exam) return;
    const examHalls = usedHalls;
    examHalls.forEach((h) => {
      assignInvigilatorsToHall(exam.id, h.id, []);
    });
    toast.info("Cleared invigilator duties for this exam.");
  };

  const downloadDutyRosterPDF = () => {
    if (!exam) return;
    const doc = new jsPDF("portrait", "mm", "a4");

    const institutionName = profile?.collegeName || "EXAM CONTROL DIVISION";
    const examHalls = usedHalls;

    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.text(institutionName, 14, 15);

    doc.setFontSize(12);
    doc.setFont("helvetica", "normal");
    doc.text("EXAM INVIGILATION DUTY ROSTER", 14, 22);

    doc.setFontSize(9);
    doc.setTextColor(80, 80, 80);
    const subheader = [
      `Exam: ${exam.name}`,
      `Date: ${exam.date || "N/A"}`,
      `Session: ${exam.session || "Morning"}`,
      exam.semester ? `Semester: ${exam.semester}` : "",
    ]
      .filter(Boolean)
      .join("   |   ");
    doc.text(subheader, 14, 28);

    const tableRows = examHalls.map((hall, idx) => {
      const assignedIds = exam.invigilatorAssignments?.[hall.id] || [];
      const assignedTeachers = assignedIds
        .map((id) => invigilators.find((i) => i.id === id))
        .filter(Boolean) as Invigilator[];

      const teacherNames = assignedTeachers.length > 0 ? assignedTeachers.map((t) => t.name).join("\n") : "Unassigned";

      const totalSeats = Math.max(0, hall.rows * hall.cols - (hall.reserved?.length || 0));
      const seatedStudents = exam.arrangement?.seats.filter((s) => String(s.hallId) === String(hall.id) && s.studentId).length ?? "-";

      return [
        idx + 1,
        hall.name,
        `${seatedStudents} / ${totalSeats}`,
        teacherNames,
      ];
    });

    autoTable(doc, {
      startY: 33,
      head: [["#", "Hall Name", "Students / Cap", "Invigilator Name(s)"]],
      body: tableRows,
      theme: "grid",
      headStyles: {
        fillColor: [35, 45, 60],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 9,
      },
      styles: {
        fontSize: 8.5,
        cellPadding: 3,
        valign: "middle",
      },
      columnStyles: {
        0: { cellWidth: 12, halign: "center" },
        1: { cellWidth: 45, fontStyle: "bold" },
        2: { cellWidth: 35, halign: "center" },
        3: { cellWidth: 90 },
      },
    });

    doc.save(`${exam.name.replace(/\s+/g, "_")}_Invigilator_Duty_Roster.pdf`);
    toast.success("Duty roster PDF downloaded!");
  };

  // Check if seats are actually allocated
  const hasAllocatedSeats = useMemo(() => {
    if (!exam?.arrangement?.seats || exam.arrangement.seats.length === 0) return false;
    return exam.arrangement.seats.some((s) => s.studentId);
  }, [exam?.arrangement]);

  // Auto-generate arrangement on first open if none exists yet or unallocated
  useEffect(() => {
    if (!loading && exam && students.length > 0 && halls.length > 0) {
      const examStudents = students.filter(
        (s) => s.active !== false && exam.classNumbers?.includes(s.classNumber)
      );
      const needsAllocation = !exam.arrangement || (!hasAllocatedSeats && examStudents.length > 0);

      if (needsAllocation) {
        const a = generateArrangement(exam, students, halls, settings?.seatCodeFormat);
        upsertExam({ ...exam, arrangement: a });
      }
    }
  }, [loading, exam?.id, hasAllocatedSeats, students.length, halls.length, settings?.seatCodeFormat]);

  if (loading) {
    return (
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        <Skeleton className="h-10 w-48 mb-6" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-96 rounded-xl" /><Skeleton className="h-96 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="p-6"><Card><CardContent className="py-12 text-center text-sm text-muted-foreground">Exam not found. <Link to="/exams" className="underline">Back to exams</Link></CardContent></Card></div>
    );
  }

  const examStudentsCount = students.filter(
    (s) => s.active !== false && exam.classNumbers?.includes(s.classNumber)
  ).length;

  if (!exam.arrangement || (!hasAllocatedSeats && examStudentsCount > 0 && halls.length > 0)) {
    return (
      <div className="p-6 max-w-7xl mx-auto space-y-4">
        <Skeleton className="h-10 w-48" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-96 rounded-xl" />
          <Skeleton className="h-96 rounded-xl" />
        </div>
      </div>
    );
  }

  const highlight = q.trim().toLowerCase();
  
  const { seatByCoord, seatByLabel } = useMemo(() => {
    const byCoord = new Map<string, typeof exam.arrangement.seats[0]>();
    const byLabel = new Map<string, typeof exam.arrangement.seats[0]>();
    if (exam?.arrangement?.seats) {
      for (const s of exam.arrangement.seats) {
        byCoord.set(`${String(s.hallId)}:${s.row}:${s.col}`, s);
        byLabel.set(`${String(s.hallId)}:${s.seatLabel}`, s);
      }
    }
    return { seatByCoord: byCoord, seatByLabel: byLabel };
  }, [exam?.arrangement?.seats]);

  const matches = highlight
    ? exam.arrangement.seats.filter((s) => {
        if (!s.studentId) return false;
        const st = studentsById.get(s.studentId);
        if (!st) return false;
        return String(st.name).toLowerCase().includes(highlight) || String(st.admissionNo).toLowerCase().includes(highlight);
      })
    : [];

  const regenerate = () => {
    if (!exam) return;
    const a = generateArrangement(exam, students, halls, settings?.seatCodeFormat, exam.arrangement?.seats);
    upsertExam({ ...exam, arrangement: a });
    toast.success("Arrangement regenerated!");
  };

  const downloadHallMapPDF = async () => {
    const container = mapExportRef.current;
    if (!container || !exam) return;
    setIsDownloadingMap(true);
    setIsHubOpen(false);
    container.classList.add("pdf-map-export");
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const html2canvas = (await import("html2canvas-pro")).default;
      const hallMaps = Array.from(container.querySelectorAll<HTMLElement>("[data-hall-map]"));
      if (hallMaps.length === 0) throw new Error("No hall maps available to export");

      const doc = new jsPDF("landscape", "mm", "a4");
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 5;

      const canvases = [] as HTMLCanvasElement[];
      for (const hallMap of hallMaps) {
        canvases.push(await html2canvas(hallMap, {
          scale: 2,
          backgroundColor: "#ffffff",
          useCORS: true,
          logging: false,
        }));
      }

      const availableWidth = pageWidth - margin * 2;
      const availableHeight = pageHeight - margin * 2;
      let currentY = margin;
      for (let index = 0; index < canvases.length; index += 1) {
        const canvas = canvases[index];
        const availableWidth = pageWidth - margin * 2;
        const widthRatio = availableWidth / canvas.width;
        const remainingHeight = pageHeight - margin - currentY;
        const ratio = Math.min(widthRatio, availableHeight / canvas.height);
        const imageWidth = canvas.width * ratio;
        const imageHeight = canvas.height * ratio;
        if (currentY > margin && imageHeight > remainingHeight) {
          doc.addPage("a4", "landscape");
          currentY = margin;
        }
        doc.addImage(
          canvas.toDataURL("image/png"),
          "PNG",
          (pageWidth - imageWidth) / 2,
          currentY,
          imageWidth,
          imageHeight,
          undefined,
          "FAST",
        );
        currentY += imageHeight + 3;
      }

      doc.save(`${exam.name.replace(/\s+/g, "_")}_Hall_Maps.pdf`);
      toast.success("Hall map PDF downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to download hall map PDF");
    } finally {
      container.classList.remove("pdf-map-export");
      setIsDownloadingMap(false);
    }
  };

  const exportExcel = async () => {
    if (selectedColumns.length === 0) {
      toast.error("Select at least one column");
      return;
    }

    const workbook = new ExcelJS.Workbook();

    let seats = [...exam!.arrangement!.seats].filter(s => s.studentId);
    
    if (exportMode === "summary-hall") {
      const classes = Array.from(new Set(seats.map(s => s.studentId ? studentsById.get(s.studentId)?.classNumber : null).filter(Boolean))) as string[];
      classes.sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
      
      const hallIds = Array.from(new Set(seats.map(s => s.hallId)));
      hallIds.sort((a, b) => {
        const hallA = halls.find(h => h.id === a)?.name || "";
        const hallB = halls.find(h => h.id === b)?.name || "";
        return hallA.localeCompare(hallB);
      });

      let summarySheet = workbook.addWorksheet('Class Summary');

      const titleRow = summarySheet.getRow(1);
      titleRow.getCell(1).value = `${exam!.name} - Class Summary Matrix`;
      titleRow.font = { bold: true, size: 14 };

      const subRow = summarySheet.getRow(2);
      subRow.getCell(1).value = [exportDate, exportSession].filter(Boolean).join("  |  ");
      subRow.font = { italic: true, size: 10 };

      const headerRow = summarySheet.getRow(4);
      headerRow.getCell(1).value = "Hall";
      classes.forEach((cls, i) => headerRow.getCell(i + 2).value = cls);
      headerRow.getCell(classes.length + 2).value = "Total";
      headerRow.font = { bold: true };
      
      let rowIndex = 5;
      const classTotals = new Array(classes.length).fill(0);
      let grandTotal = 0;

      hallIds.forEach(hallId => {
        const hallName = halls.find(h => h.id === hallId)?.name || "Unknown";
        const row = summarySheet.getRow(rowIndex++);
        row.getCell(1).value = hallName;
        
        let hallTotal = 0;
        classes.forEach((cls, i) => {
          const count = seats.filter(s => String(s.hallId) === String(hallId) && s.studentId && studentsById.get(s.studentId)?.classNumber === cls).length;
          row.getCell(i + 2).value = count;
          hallTotal += count;
          classTotals[i] += count;
        });
        row.getCell(classes.length + 2).value = hallTotal;
        grandTotal += hallTotal;
      });

      const totalRow = summarySheet.getRow(rowIndex++);
      totalRow.getCell(1).value = "Total";
      classTotals.forEach((tot, i) => totalRow.getCell(i + 2).value = tot);
      totalRow.getCell(classes.length + 2).value = grandTotal;
      totalRow.font = { bold: true };

      summarySheet.columns.forEach(column => {
        column.width = 15;
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      saveAs(blob, `${exam!.name.replace(/\s+/g, "_")}_summary.xlsx`);
      setIsHubOpen(false);
      return;
    } else if (exportMode === "summary-per-hall") {
      const classes = Array.from(new Set(seats.map(s => s.studentId ? studentsById.get(s.studentId)?.classNumber : null).filter(Boolean))) as string[];
      classes.sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
      
      const hallIds = Array.from(new Set(seats.map(s => s.hallId)));
      hallIds.sort((a, b) => {
        const hallA = halls.find(h => h.id === a)?.name || "";
        const hallB = halls.find(h => h.id === b)?.name || "";
        return hallA.localeCompare(hallB);
      });

      let summarySheet = workbook.addWorksheet('Class Summary Per Hall');
      let rowIndex = 1;

      hallIds.forEach(hallId => {
        const hallName = halls.find(h => h.id === hallId)?.name || "Unknown";
        
        const titleRow = summarySheet.getRow(rowIndex++);
        titleRow.getCell(1).value = `Hall: ${hallName}`;
        titleRow.font = { bold: true, size: 14 };
        summarySheet.mergeCells(rowIndex - 1, 1, rowIndex - 1, 2);

        const subRow = summarySheet.getRow(rowIndex++);
        subRow.getCell(1).value = [exportDate, exportSession].filter(Boolean).join("  |  ");
        subRow.font = { italic: true, size: 9 };
        summarySheet.mergeCells(rowIndex - 1, 1, rowIndex - 1, 2);
        
        const headerRow = summarySheet.getRow(rowIndex++);
        headerRow.getCell(1).value = "Class";
        headerRow.getCell(2).value = "Students";
        headerRow.font = { bold: true };
        headerRow.getCell(1).border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        headerRow.getCell(2).border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        
        let hallTotal = 0;
        classes.forEach(cls => {
          const count = seats.filter(s => String(s.hallId) === String(hallId) && s.studentId && studentsById.get(s.studentId)?.classNumber === cls).length;
          if (count > 0) {
            const row = summarySheet.getRow(rowIndex++);
            row.getCell(1).value = cls;
            row.getCell(2).value = count;
            row.getCell(1).border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
            row.getCell(2).border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
            hallTotal += count;
          }
        });

        if (hallTotal > 0) {
          const totalRow = summarySheet.getRow(rowIndex++);
          totalRow.getCell(1).value = "Total";
          totalRow.getCell(2).value = hallTotal;
          totalRow.font = { bold: true };
          totalRow.getCell(1).border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
          totalRow.getCell(2).border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        }
        
        rowIndex += 2;
      });

      summarySheet.columns.forEach(column => {
        column.width = 25;
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      saveAs(blob, `${exam!.name.replace(/\s+/g, "_")}_summary_per_hall.xlsx`);
      setIsHubOpen(false);
      return;
    }

    const headers = AVAILABLE_COLUMNS.filter(c => selectedColumns.includes(c.id));
    const headRow = headers.map(h => h.label);
    const colsPerTable = headers.length;

    let currentStartRow = 1;
    let currentStartCol = 1;
    let maxRowInBand = 1;
    let tablesInCurrentRow = 0;

    const worksheet = workbook.addWorksheet('Seating Arrangement');

    let maxTablesPerRow = 7;
    if (colsPerTable >= 4) maxTablesPerRow = 2;
    else if (colsPerTable >= 3) maxTablesPerRow = 4;

    const addGroup = (title: string, groupSeats: typeof seats) => {
      if (printLayout) {
        if (tablesInCurrentRow >= maxTablesPerRow) {
          worksheet.getRow(maxRowInBand).addPageBreak();
          currentStartRow = maxRowInBand + 1;
          currentStartCol = 1;
          tablesInCurrentRow = 0;
        }

        let r = currentStartRow;
        let c = currentStartCol;

        const titleRow = worksheet.getRow(r);
        titleRow.getCell(c).value = title;
        titleRow.getCell(c).font = { bold: true, size: 12 };
        titleRow.getCell(c).alignment = { horizontal: 'center', vertical: 'middle' };
        worksheet.mergeCells(r, c, r, c + colsPerTable - 1);
        
        for (let i = 0; i < colsPerTable; i++) {
          const cell = titleRow.getCell(c + i);
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E0E0' } };
          cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        }
        r++;

        const subRow = worksheet.getRow(r);
        subRow.getCell(c).value = [exportDate, exportSession].filter(Boolean).join("  |  ");
        subRow.getCell(c).font = { size: 9, italic: true };
        subRow.getCell(c).alignment = { horizontal: 'center', vertical: 'middle' };
        worksheet.mergeCells(r, c, r, c + colsPerTable - 1);
        for (let i = 0; i < colsPerTable; i++) {
          const cell = subRow.getCell(c + i);
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F5F5' } };
          cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        }
        r++;

        const headerRow = worksheet.getRow(r);
        headRow.forEach((h, i) => {
          const cell = headerRow.getCell(c + i);
          cell.value = h;
          cell.font = { bold: true };
          cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        });
        r++;

        groupSeats.forEach(seat => {
          const hall = halls.find(h => h.id === seat.hallId)!;
          const st = seat.studentId ? studentsById.get(seat.studentId) : null;
          
          const dataRow = worksheet.getRow(r);
          headers.forEach((col, i) => {
            let val = "";
            switch (col.id) {
              case "admissionNo": val = st?.admissionNo ?? (seat.reserved ? "RESERVED" : ""); break;
              case "name": val = st?.name ?? ""; break;
              case "gender": val = st?.gender ?? ""; break;
              case "seatLabel": val = seat.seatLabel; break;
              case "hallName": val = hall.name; break;
              case "classNumber": val = st ? st.classNumber : ""; break;
              case "invigilator": {
                const invIds = exam?.invigilatorAssignments?.[seat.hallId] || [];
                val = invIds.map(id => invigilators.find(i => i.id === id)?.name).filter(Boolean).join(", ");
                break;
              }
            }
            const cell = dataRow.getCell(c + i);
            cell.value = val;
            cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
          });
          r++;
        });

        if (r - 1 > maxRowInBand) maxRowInBand = r - 1;
        currentStartCol += colsPerTable + 1;
        tablesInCurrentRow++;
      } else {
        const currentRow = worksheet.lastRow ? worksheet.lastRow.number + 2 : 1;
        const titleRow = worksheet.getRow(currentRow);
        titleRow.getCell(1).value = title;
        titleRow.font = { bold: true, size: 14 };
        titleRow.alignment = { horizontal: 'center', vertical: 'middle' };
        worksheet.mergeCells(currentRow, 1, currentRow, headers.length);
        
        const titleCell = worksheet.getCell(currentRow, 1);
        titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E0E0' } };
        titleCell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        
        for (let i = 1; i < headers.length; i++) {
          titleRow.getCell(1 + i).border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        }

        const subRow = worksheet.getRow(currentRow + 1);
        subRow.getCell(1).value = [exportDate, exportSession].filter(Boolean).join("  |  ");
        subRow.font = { size: 9, italic: true };
        subRow.alignment = { horizontal: 'center', vertical: 'middle' };
        worksheet.mergeCells(currentRow + 1, 1, currentRow + 1, headers.length);

        const headerRow = worksheet.getRow(currentRow + 2);
        headRow.forEach((h, i) => {
          const cell = headerRow.getCell(i + 1);
          cell.value = h;
          cell.font = { bold: true };
          cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        });

        groupSeats.forEach((seat, idx) => {
          const hall = halls.find(h => h.id === seat.hallId)!;
          const st = seat.studentId ? studentsById.get(seat.studentId) : null;
          const dataRow = worksheet.getRow(currentRow + 3 + idx);
          headers.forEach((col, i) => {
            let val = "";
            switch (col.id) {
              case "admissionNo": val = st?.admissionNo ?? (seat.reserved ? "RESERVED" : ""); break;
              case "name": val = st?.name ?? ""; break;
              case "gender": val = st?.gender ?? ""; break;
              case "seatLabel": val = seat.seatLabel; break;
              case "hallName": val = hall.name; break;
              case "classNumber": val = st ? st.classNumber : ""; break;
              case "invigilator": {
                const invIds = exam?.invigilatorAssignments?.[seat.hallId] || [];
                val = invIds.map(id => invigilators.find(i => i.id === id)?.name).filter(Boolean).join(", ");
                break;
              }
            }
            const cell = dataRow.getCell(i + 1);
            cell.value = val;
            cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
          });
        });
      }
    };

    if (exportMode === "class") {
      const classes = Array.from(new Set(seats.map(s => s.studentId ? studentsById.get(s.studentId)?.classNumber : null).filter(Boolean)));
      classes.sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
      classes.forEach(cls => {
        let classSeats = seats.filter(s => s.studentId && studentsById.get(s.studentId)?.classNumber === cls);
        classSeats.sort((a, b) => {
          const stA = studentsById.get(a.studentId!);
          const stB = studentsById.get(b.studentId!);
          return String(stA?.admissionNo || "").localeCompare(String(stB?.admissionNo || ""), undefined, { numeric: true });
        });
        if (classSeats.length > 0) {
          addGroup(`Class: ${cls}`, classSeats);
        }
      });
    } else {
      const hallIds = Array.from(new Set(seats.map(s => s.hallId)));
      hallIds.sort((a, b) => {
        const hallA = halls.find(h => h.id === a)?.name || "";
        const hallB = halls.find(h => h.id === b)?.name || "";
        return hallA.localeCompare(hallB);
      });
      hallIds.forEach(hallId => {
        let hallSeats = seats.filter(s => s.hallId === hallId);
        hallSeats.sort((a, b) => {
          const stA = a.studentId ? studentsById.get(a.studentId) : null;
          const stB = b.studentId ? studentsById.get(b.studentId) : null;
          return String(stA?.admissionNo || "").localeCompare(String(stB?.admissionNo || ""), undefined, { numeric: true });
        });
        if (hallSeats.length > 0) {
          const hallName = halls.find(h => h.id === hallId)?.name || "Unknown Hall";
          addGroup(`Hall: ${hallName}`, hallSeats);
        }
      });
    }

    worksheet.columns.forEach(column => {
      let maxLength = 0;
      column.eachCell!({ includeEmpty: true }, cell => {
        const columnLength = cell.value ? cell.value.toString().length : 10;
        if (columnLength > maxLength) maxLength = columnLength;
      });
      column.width = maxLength < 10 ? 10 : maxLength + 2;
    });

    if (printLayout) {
      for (let i = 1; i < maxTablesPerRow; i++) {
        const spacerCol = i * (colsPerTable + 1);
        worksheet.getColumn(spacerCol).width = 1.5;
      }

      worksheet.pageSetup.orientation = 'landscape';
      worksheet.pageSetup.paperSize = 9;
      worksheet.pageSetup.margins = { left: 0.25, right: 0.25, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 };
      worksheet.pageSetup.fitToPage = true;
      worksheet.pageSetup.fitToWidth = 1;
      worksheet.pageSetup.fitToHeight = 0;
      
      const maxCol = maxTablesPerRow * (colsPerTable + 1) - 1;
      const maxColLetter = worksheet.getColumn(maxCol).letter;
      worksheet.pageSetup.printArea = `A1:${maxColLetter}${maxRowInBand}`;
    }

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    saveAs(blob, `${exam!.name.replace(/\s+/g, "_")}_seating.xlsx`);
    setIsHubOpen(false);
  };

  const downloadPDF = () => {
    if (selectedColumns.length === 0) {
      toast.error("Select at least one column");
      return;
    }
    const doc = new jsPDF(printLayout ? 'l' : 'p', 'mm', 'a4');
    const headers = AVAILABLE_COLUMNS.filter(c => selectedColumns.includes(c.id));
    
    let seats = [...exam!.arrangement!.seats].filter(s => s.studentId);
    
    if (exportMode === "summary-hall") {
      const doc = new jsPDF('p', 'mm', 'a4');
      const pageWidth = doc.internal.pageSize.getWidth();

      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.setTextColor(20, 30, 55);
      doc.text(`${exam!.name} - Class Summary Matrix`, 14, 15);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(100, 110, 120);
      const metaText = [
        exportDate || exam!.date || "",
        exportSession || exam!.session || "",
        exam!.semester ? `Semester: ${exam!.semester}` : "",
        (exam as any)?.subject ? `Subject: ${(exam as any).subject}` : ""
      ].filter(Boolean).join("  |  ");
      doc.text(metaText, 14, 21);

      doc.setDrawColor(220, 225, 230);
      doc.setLineWidth(0.5);
      doc.line(14, 24, pageWidth - 14, 24);

      const classes = Array.from(new Set(seats.map(s => s.studentId ? studentsById.get(s.studentId)?.classNumber : null).filter(Boolean))) as string[];
      classes.sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
      
      const hallIds = Array.from(new Set(seats.map(s => String(s.hallId))));
      hallIds.sort((a, b) => {
        const hallA = halls.find(h => String(h.id) === String(a))?.name || "";
        const hallB = halls.find(h => String(h.id) === String(b))?.name || "";
        return hallA.localeCompare(hallB, undefined, { numeric: true });
      });

      const head = [["Hall", ...classes, "Total"]];
      const body: any[][] = [];
      const classTotals = new Array(classes.length).fill(0);
      let grandTotal = 0;

      hallIds.forEach(hallId => {
        const hallObj = halls.find(h => String(h.id) === String(hallId));
        const hallName = hallObj?.name || `Hall ${hallId}`;
        let hallTotal = 0;
        const rowData: any[] = [hallName];

        classes.forEach((cls, idx) => {
          const count = seats.filter(s => String(s.hallId) === String(hallId) && s.studentId && studentsById.get(s.studentId)?.classNumber === cls).length;
          rowData.push(count || 0);
          hallTotal += count;
          classTotals[idx] += count;
        });

        rowData.push(hallTotal);
        grandTotal += hallTotal;
        body.push(rowData);
      });

      body.push([
        { content: "Total", styles: { fontStyle: 'bold', fillColor: [240, 243, 248] } },
        ...classTotals.map(t => ({ content: t, styles: { fontStyle: 'bold', fillColor: [240, 243, 248] } })),
        { content: grandTotal, styles: { fontStyle: 'bold', fillColor: [240, 243, 248] } }
      ]);

      autoTable(doc, {
        startY: 28,
        head: head,
        body: body,
        theme: 'grid',
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: "bold", halign: "center", fontSize: 9, cellPadding: 2 },
        styles: { fontSize: 8.5, cellPadding: 1.5, halign: 'center', textColor: [40, 50, 60] },
        columnStyles: {
          0: { halign: 'left', fontStyle: 'bold' }
        }
      });

      doc.save(`${exam!.name.replace(/\s+/g, "_")}_summary.pdf`);
      setIsHubOpen(false);
      return;
    }

    if (exportMode === "summary-per-hall") {
      const doc = new jsPDF('p', 'mm', 'a4');
      const pageWidth = doc.internal.pageSize.getWidth();

      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.setTextColor(20, 30, 55);
      doc.text(`${exam!.name} - Class Summary (Per Hall)`, 14, 15);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(100, 110, 120);
      const metaText = [
        exportDate || exam!.date || "",
        exportSession || exam!.session || "",
        exam!.semester ? `Semester: ${exam!.semester}` : "",
        (exam as any)?.subject ? `Subject: ${(exam as any).subject}` : ""
      ].filter(Boolean).join("  |  ");
      doc.text(metaText, 14, 21);

      doc.setDrawColor(220, 225, 230);
      doc.setLineWidth(0.5);
      doc.line(14, 24, pageWidth - 14, 24);

      const classes = Array.from(new Set(seats.map(s => s.studentId ? studentsById.get(s.studentId)?.classNumber : null).filter(Boolean))) as string[];
      classes.sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
      
      const hallIds = Array.from(new Set(seats.map(s => String(s.hallId))));
      hallIds.sort((a, b) => {
        const hallA = halls.find(h => String(h.id) === String(a))?.name || "";
        const hallB = halls.find(h => String(h.id) === String(b))?.name || "";
        return hallA.localeCompare(hallB, undefined, { numeric: true });
      });

      let currentY = 29;

      hallIds.forEach(hallId => {
        const hallObj = halls.find(h => String(h.id) === String(hallId));
        const hallName = hallObj?.name || `Hall ${hallId}`;
        
        const body: any[][] = [];
        let hallTotal = 0;
        
        classes.forEach(cls => {
          const count = seats.filter(s => String(s.hallId) === String(hallId) && s.studentId && studentsById.get(s.studentId)?.classNumber === cls).length;
          if (count > 0) {
            hallTotal += count;
            body.push([cls, count]);
          }
        });
        
        if (hallTotal === 0) return;

        body.push([
          { content: "Total Students", styles: { fontStyle: 'bold', fillColor: [240, 243, 248] } },
          { content: hallTotal, styles: { fontStyle: 'bold', fillColor: [240, 243, 248] } }
        ]);

        const estimatedHeight = 12 + (body.length * 6) + 10;
        if (currentY + estimatedHeight > 280) {
          doc.addPage();
          currentY = 15;
        }

        doc.setFontSize(11);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(30, 41, 59);
        doc.text(`Hall: ${hallName}`, 14, currentY);

        autoTable(doc, {
          startY: currentY + 3,
          head: [["Class", "Student Count"]],
          body: body,
          theme: 'grid',
          headStyles: {
            fillColor: [30, 41, 59],
            textColor: [255, 255, 255],
            fontStyle: "bold",
            halign: "center",
            fontSize: 9.5,
            cellPadding: 2,
          },
          styles: {
            fontSize: 9.5,
            cellPadding: 2,
            textColor: [40, 50, 60],
          },
          columnStyles: {
            0: { halign: 'left', cellWidth: 'auto' },
            1: { halign: 'center', cellWidth: 50 },
          }
        });
        
        currentY = (doc as any).lastAutoTable.finalY + 8;
      });

      doc.save(`${exam!.name.replace(/\s+/g, "_")}_summary_per_hall.pdf`);
      setIsHubOpen(false);
      return;
    }

    if (exportMode === "class") {
      seats.sort((a, b) => {
        const stA = a.studentId ? studentsById.get(a.studentId) : null;
        const stB = b.studentId ? studentsById.get(b.studentId) : null;
        const classA = String(stA?.classNumber || "");
        const classB = String(stB?.classNumber || "");
        if (classA !== classB) return classA.localeCompare(classB, undefined, { numeric: true });
        const admA = String(stA?.admissionNo || "");
        const admB = String(stB?.admissionNo || "");
        return admA.localeCompare(admB, undefined, { numeric: true });
      });
    } else {
      seats.sort((a, b) => {
        const hallA = halls.find(h => h.id === a.hallId)?.name || "";
        const hallB = halls.find(h => h.id === b.hallId)?.name || "";
        if (hallA !== hallB) return hallA.localeCompare(hallB);
        const stA = a.studentId ? studentsById.get(a.studentId) : null;
        const stB = b.studentId ? studentsById.get(b.studentId) : null;
        return String(stA?.admissionNo || "").localeCompare(String(stB?.admissionNo || ""), undefined, { numeric: true });
      });
    }

    const groups = new Map<string, typeof seats>();
    if (exportMode === "class") {
      const classes = Array.from(new Set(seats.map(s => s.studentId ? studentsById.get(s.studentId)?.classNumber : null).filter(Boolean)));
      classes.sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
      classes.forEach(cls => {
        const classSeats = seats.filter(s => s.studentId && studentsById.get(s.studentId)?.classNumber === cls);
        if (classSeats.length > 0) groups.set(`Class: ${cls}`, classSeats);
      });
    } else {
      const hallIds = Array.from(new Set(seats.map(s => s.hallId)));
      hallIds.sort((a, b) => {
        const hallA = halls.find(h => h.id === a)?.name || "";
        const hallB = halls.find(h => h.id === b)?.name || "";
        return hallA.localeCompare(hallB);
      });
      hallIds.forEach(hallId => {
        const hallSeats = seats.filter(s => s.hallId === hallId);
        if (hallSeats.length > 0) {
          const hallName = halls.find(h => h.id === hallId)?.name || "Unknown Hall";
          const invIds = exam?.invigilatorAssignments?.[hallId] || [];
          const teacherNames = invIds.map(id => invigilators.find(i => i.id === id)?.name).filter(Boolean).join(", ");
          const groupTitle = teacherNames ? `Hall: ${hallName} (Invigilator: ${teacherNames})` : `Hall: ${hallName}`;
          groups.set(groupTitle, hallSeats);
        }
      });
    }

    const groupEntries = Array.from(groups.entries());

    if (!printLayout) {
      const headRow = [["#", ...headers.map(h => h.label)]];
      let first = true;
      for (const [title, groupSeats] of groupEntries) {
        if (!first) doc.addPage();
        first = false;
        doc.setFontSize(14);
        doc.text(`${exam!.name} - Seating Arrangement (${title})`, 14, 13);
        doc.setFontSize(9);
        doc.setTextColor(100, 110, 120);
        doc.text([exportDate, exportSession, `Semester ${exam!.semester}`].filter(Boolean).join("  |  "), 14, 19);

        const body = groupSeats.map((seat, i) => {
          const hall = halls.find((h) => h.id === seat.hallId)!;
          const st = seat.studentId ? studentsById.get(seat.studentId) : null;
          const rowData = headers.map(c => {
            switch (c.id) {
              case "admissionNo": return st?.admissionNo ?? (seat.reserved ? "RESERVED" : "");
              case "name": return st?.name ?? "";
              case "gender": return st?.gender ?? "";
              case "seatLabel": return seat.seatLabel;
              case "hallName": return hall.name;
              case "classNumber": return st ? st.classNumber : "";
              case "invigilator": {
                const invIds = exam?.invigilatorAssignments?.[seat.hallId] || [];
                return invIds.map(id => invigilators.find(i => i.id === id)?.name).filter(Boolean).join(", ");
              }
              default: return "";
            }
          });
          return [i + 1, ...rowData];
        });
        autoTable(doc, {
          startY: 24, head: headRow, body, theme: "grid",
          headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0], fontStyle: "bold" },
          styles: { fontSize: 9, cellPadding: 1 },
        });
      }
    } else {
      const colsPerTable = headers.length;
      
      let maxTablesPerRow = 7;
      let tableWidth = 36;
      let gapX = 3;
      if (colsPerTable >= 4) {
        maxTablesPerRow = 2;
        tableWidth = 125;
        gapX = 10;
      } else if (colsPerTable >= 3) {
        maxTablesPerRow = 4;
        tableWidth = 60;
        gapX = 5;
      }

      const totalRowWidth = maxTablesPerRow * tableWidth + (maxTablesPerRow - 1) * gapX;
      const marginX = (297 - totalRowWidth) / 2;

      const maxRowsPerCol = 30;

      const columnBlocks: Array<[string, typeof seats]> = [];
      for (const [title, groupSeats] of groupEntries) {
        if (groupSeats.length === 0) continue;
        for (let offset = 0; offset < groupSeats.length; offset += maxRowsPerCol) {
          const chunk = groupSeats.slice(offset, offset + maxRowsPerCol);
          const isContinuation = offset > 0;
          const blockTitle = isContinuation ? `${title} (Cont.)` : title;
          columnBlocks.push([blockTitle, chunk]);
        }
      }

      for (let i = 0; i < columnBlocks.length; i += maxTablesPerRow) {
        if (i > 0) doc.addPage();
        
        const bandGroups = columnBlocks.slice(i, i + maxTablesPerRow);
        
        bandGroups.forEach(([title, groupSeats], idx) => {
          const startX = marginX + idx * (tableWidth + gapX);

          const subheaderText = [exportDate, exportSession].filter(Boolean).join("  |  ");

          const head = [
            [{ content: title, colSpan: colsPerTable, styles: { halign: 'center', fontStyle: 'bold', fillColor: [220, 225, 235], textColor: [30, 41, 59], cellPadding: 1 } }],
            [{ content: subheaderText || " ", colSpan: colsPerTable, styles: { halign: 'center', fontStyle: 'normal', fontSize: 6.5, fillColor: [242, 245, 250], textColor: [70, 80, 95], cellPadding: 0.6 } }],
            headers.map(h => h.label)
          ];

          const body = groupSeats.map((seat) => {
            const hall = halls.find((h) => String(h.id) === String(seat.hallId));
            const st = seat.studentId ? studentsById.get(seat.studentId) : null;
            return headers.map(c => {
              switch (c.id) {
                case "admissionNo": return st?.admissionNo ?? (seat.reserved ? "RESERVED" : "");
                case "name": return st?.name ?? "";
                case "gender": return st?.gender ?? "";
                case "seatLabel": return seat.seatLabel;
                case "hallName": return hall ? hall.name : "";
                case "classNumber": return st ? st.classNumber : "";
                case "invigilator": {
                  const invIds = exam?.invigilatorAssignments?.[seat.hallId] || [];
                  return invIds.map(id => invigilators.find(i => i.id === id)?.name).filter(Boolean).join(", ");
                }
                default: return "";
              }
            });
          });

          autoTable(doc, {
            startY: 12,
            margin: { left: startX, right: 297 - (startX + tableWidth) },
            tableWidth: tableWidth,
            head: head as any,
            body: body,
            theme: 'grid',
            pageBreak: 'avoid',
            rowPageBreak: 'avoid',
            styles: { fontSize: 8, cellPadding: 1, textColor: [30, 41, 59], lineColor: [180, 190, 200], lineWidth: 0.1, halign: 'center' },
            headStyles: { fillColor: [240, 243, 248], textColor: [30, 41, 59], fontStyle: "bold", cellPadding: 0.8 },
            columnStyles: colsPerTable === 2 ? {
              0: { cellWidth: 15.5, halign: 'center' },
              1: { cellWidth: tableWidth - 15.5, halign: 'center' }
            } : {}
          });
        });
      }
    }

    doc.save(`${exam!.name.replace(/\s+/g, "_")}_seating.pdf`);
    setIsHubOpen(false);
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-4 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-semibold">{exam.name}</h1>
          <p className="text-sm text-muted-foreground">{exam.date} · {exam.session} · Semester {exam.semester}</p>
          <div className="flex gap-1.5 mt-2 flex-wrap">
            <Badge>{exam.arrangement.seats.filter((s) => s.studentId).length} seated</Badge>
            {exam.arrangement.unallocated.length > 0 && <Badge variant="destructive">{exam.arrangement.unallocated.length} unallocated</Badge>}
            <Badge variant="secondary">
              {exam.rules.sameClass === "never" ? "Never adjacent" : exam.rules.sameClass === "gap" ? "1-seat gap" : exam.rules.sameClass === "sameRow" ? "Same row" : "No same-class rule"}
            </Badge>
            <Badge variant="outline">
              {exam.rules?.fillStrategy === "fill" ? "Fill hall completely" : "Balanced across halls"}
            </Badge>
            <Badge variant="outline" className={exam.rules?.balanceClassesEqually === false ? "border-amber-500/40 text-amber-600 dark:text-amber-400" : "text-muted-foreground"}>
              {exam.rules?.balanceClassesEqually === false ? "Classes sequential" : "Classes balanced"}
            </Badge>
            {exam.rules.fixClassSeats && <Badge variant="secondary">Fixed Class Pattern</Badge>}
            {exam.rules.leaveAlternate && <Badge variant="secondary">Checkerboard</Badge>}
          </div>
        </div>
        <div className="flex gap-2 w-full sm:w-auto flex-wrap">
          <Button
            variant="outline"
            className="flex-1 sm:flex-none cursor-pointer"
            onClick={regenerate}
          >
            <RefreshCw className="sm:mr-1.5 h-4 w-4" />
            <span className="inline">Regenerate</span>
          </Button>

          <Button
            className="flex-1 sm:flex-none bg-primary text-primary-foreground hover:bg-primary/90 font-semibold cursor-pointer shadow-xs gap-1.5"
            onClick={() => {
              setHubTab("duties");
              setIsHubOpen(true);
            }}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Print, Export & Duties</span>
          </Button>
        </div>
      </div>

      <Card className="no-print"> 
        <CardContent className="py-3 flex items-center gap-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a student by name or admission no…" className="border-0 focus-visible:ring-0 shadow-none" />
          {matches.length > 0 && <Badge variant="secondary">{matches.length} match{matches.length > 1 ? "es" : ""}</Badge>}
        </CardContent>
      </Card>

      {matches.length > 0 && (
        <Card className="no-print">
          <CardContent className="py-3">
            <ul className="text-sm space-y-1">
              {matches.slice(0, 5).map((m) => {
                const st = studentsById.get(m.studentId!)!;
                const hall = halls.find((h) => h.id === m.hallId)!;
                return <li key={m.studentId}><span className="font-medium">{st.name}</span> <span className="text-muted-foreground">({st.admissionNo})</span> → <span className="font-mono">{hall.name} · {m.seatLabel}</span></li>;
              })}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className="flex gap-3 text-xs text-muted-foreground no-print flex-wrap items-center">
        {examClassesWithColors.map(({ cls, color }) => (
          <LegendDot key={cls} color={color!} label={`Class ${cls}`} />
        ))}
        {/* <LegendDot color="var(--color-seat-male)" label={examClassesWithColors.length > 0 ? "Male (Default)" : "Male"} />
        <LegendDot color="var(--color-seat-female)" label={examClassesWithColors.length > 0 ? "Female (Default)" : "Female"} /> */}
        <LegendDot color="var(--color-seat-reserved)" label="Blocked / Reserved" />
        <LegendDot color="var(--color-seat-empty)" label="Empty" />
      </div>

      <div ref={mapExportRef} className="space-y-6">
        {usedHalls.map((hall) => {
          const hallSeats = exam.arrangement!.seats.filter((s) => String(s.hallId) === String(hall.id));
          const seated = hallSeats.filter((s) => s.studentId).length;
          const totalSeats = hall.rows * hall.cols;
          const reservedList = hall.reserved || [];
          const blockedCount = hallSeats.filter((s) => s.reserved).length || reservedList.length;
          const usableCapacity = Math.max(0, totalSeats - blockedCount);
          const remaining = Math.max(0, usableCapacity - seated);

          // Calculate student count from each class for this hall
          const classCounts = new Map<string, number>();
          hallSeats.forEach((s) => {
            if (s.studentId) {
              const st = studentsById.get(s.studentId);
              if (st?.classNumber) {
                classCounts.set(st.classNumber, (classCounts.get(st.classNumber) || 0) + 1);
              }
            }
          });
          const sortedClassList = Array.from(classCounts.entries()).sort(([a], [b]) =>
            a.localeCompare(b, undefined, { numeric: true })
          );

          return (
            <Card data-hall-map key={hall.id} className="print:break-inside-avoid print:shadow-none print:mb-3">
              <CardHeader className="p-3.5 sm:p-5 pb-1.5 sm:pb-2 space-y-1.5 print:p-2.5 print:pb-1 print:space-y-1">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <CardTitle className="text-base sm:text-lg font-bold">{hall.name}</CardTitle>
                    {(printMapDate || printMapSession) && (
                      <Badge variant="outline" className="text-xs font-normal print:text-[10px] print:py-0 print:px-1.5">
                        {[printMapDate, printMapSession].filter(Boolean).join("  |  ")}
                      </Badge>
                    )}
                  </div>

                  {(() => {
                    const assignedInvIds = exam.invigilatorAssignments?.[hall.id] || [];
                    const assignedTeachers = assignedInvIds
                      .map((id) => invigilators.find((i) => i.id === id))
                      .filter(Boolean) as typeof invigilators;

                    const unassignedTeachers = invigilators.filter(
                      (t) => t.active && !assignedInvIds.includes(t.id)
                    );

                    return (
                      <div className="flex items-center gap-1.5 flex-wrap text-xs sm:self-center">
                        <span className="font-medium text-muted-foreground flex items-center gap-1 shrink-0 print:text-black">
                          <UserCheck className="h-3.5 w-3.5 text-emerald-600 print:text-black" />
                          <span>Invigilator{assignedTeachers.length > 1 ? "s" : ""}:</span>
                        </span>

                        {assignedTeachers.length === 0 ? (
                          <Badge variant="outline" className="text-[11px] font-normal text-amber-600 bg-amber-50 dark:bg-amber-950/30 border-amber-200 print:hidden">
                            Unassigned
                          </Badge>
                        ) : (
                          assignedTeachers.map((teacher) => {
                            const hasConflict = getConflictWarning(teacher.id);
                            return (
                              <Badge
                                key={teacher.id}
                                variant="secondary"
                                className={`text-[11px] print:text-[10px] print:py-0 font-medium flex items-center gap-1.5 ${
                                  hasConflict && hasConflict.length > 1
                                    ? "bg-amber-100 text-amber-900 border-amber-400 dark:bg-amber-950/50 dark:text-amber-300 print:bg-transparent print:text-black print:border-border"
                                    : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 print:bg-transparent print:text-black print:border-border"
                                }`}
                              >
                                <span>{teacher.name}</span>
                                {teacher.designation && <span className="text-[9px] opacity-70 print:hidden">({teacher.designation})</span>}
                                {hasConflict && hasConflict.length > 1 && (
                                  <span title="Assigned to multiple halls at same time" className="no-print">
                                    <AlertTriangle className="h-3 w-3 text-amber-600" />
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveTeacher(hall.id, teacher.id);
                                  }}
                                  className="no-print hover:text-destructive text-muted-foreground transition-colors p-0.5 cursor-pointer"
                                  title="Remove teacher"
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              </Badge>
                            );
                          })
                        )}

                        {/* Quick inline Assign Dropdown on the Hall card */}
                        <div className="no-print">
                          <Select
                            value=""
                            onValueChange={(teacherId) => {
                              if (teacherId) handleAssignTeacher(hall.id, teacherId);
                            }}
                          >
                            <SelectTrigger className="h-6 text-[10px] px-2 py-0 border-dashed hover:border-solid w-auto gap-1">
                              <SelectValue placeholder="+ Assign" />
                            </SelectTrigger>
                            <SelectContent>
                              {unassignedTeachers.length === 0 ? (
                                <div className="p-2 text-xs text-muted-foreground text-center">All active teachers assigned</div>
                              ) : (
                                unassignedTeachers.map((t) => (
                                  <SelectItem key={t.id} value={t.id} className="text-xs">
                                    <span className="font-medium">{t.name}</span>
                                    {t.designation ? ` (${t.designation})` : ""}
                                    <span className="text-[10px] text-muted-foreground ml-2">· {dutyCounts[t.id] || 0} duties</span>
                                  </SelectItem>
                                ))
                              )}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <p className="text-xs text-muted-foreground no-print">
                  Usable Seats {usableCapacity} ({totalSeats} total, {blockedCount} blocked) · Allocated {seated} · Remaining {remaining}
                </p>

                {sortedClassList.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5 print:gap-1 print:pt-0">
                    {sortedClassList.map(([cls, count]) => {
                      const isSelected = highlightedClassHall?.hallId === hall.id && highlightedClassHall?.classNumber === cls;
                      const classColor = settings?.classColors?.[cls];
                      return (
                        <button
                          key={cls}
                          type="button"
                          onClick={() => {
                            setHighlightedClassHall((prev) =>
                              prev?.hallId === hall.id && prev?.classNumber === cls ? null : { hallId: hall.id, classNumber: cls }
                            );
                          }}
                          title={`Click to highlight all Class ${cls} students in ${hall.name}`}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] print:text-[9.5px] print:px-1.5 print:py-0 font-medium border rounded transition-all cursor-pointer ${
                            isSelected
                              ? "bg-amber-400 text-black font-bold border-amber-500 shadow-sm ring-2 ring-amber-400/60"
                              : "bg-secondary text-secondary-foreground border-border hover:bg-accent print:bg-secondary print:text-secondary-foreground"
                          }`}
                          style={
                            classColor && !isSelected
                              ? {
                                  borderLeftColor: classColor,
                                  borderLeftWidth: "3px",
                                }
                              : undefined
                          }
                        >
                          {classColor && (
                            <span
                              className="w-1.5 h-1.5 rounded-full inline-block shrink-0 shadow-2xs"
                              style={{ backgroundColor: classColor }}
                            />
                          )}
                          <span>CL {cls}:</span>
                          <span className="font-bold">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </CardHeader>
              <CardContent className="p-3.5 sm:p-6 pt-1 sm:pt-2 print:p-2.5 print:pt-0.5 min-w-0">
                <div className="mb-2 text-center text-[10px] print:text-[9px] uppercase tracking-widest text-muted-foreground border-b pb-0.5 font-medium print:mb-1.5">Front of hall</div>
                <p className="mb-2 text-xs text-muted-foreground sm:hidden no-print">Swipe sideways to see all seats</p>
                <div className="overflow-x-auto pb-1 -mx-3.5 sm:mx-0 px-3.5 sm:px-0" tabIndex={0} role="region" aria-label={`${hall.name} seating map, scroll horizontally to see all seats`}>
                  {hall.blocks && hall.blocks.length > 0 ? (
                    <div className="flex flex-row flex-nowrap gap-3 sm:gap-4 print:flex-nowrap print:gap-3 items-start justify-center w-max min-w-full sm:w-full">
                      {(() => {
                        let runningCol = 0;
                        return hall.blocks.map((block, blockIdx) => {
                          const startCol = runningCol;
                          runningCol += block.cols;

                          return (
                            <div key={block.id || blockIdx} className="flex-1 min-w-max sm:min-w-0 flex flex-col gap-1.5">
                              <div className="no-print text-center text-xs font-semibold py-1 px-2 bg-muted/80 rounded border shadow-2xs text-foreground">
                                {block.name} ({block.rows}R × {block.cols}C)
                              </div>
                              <div
                                className="preview-seat-grid grid gap-1 sm:gap-1.5 print:gap-1 w-full"
                                style={{ gridTemplateColumns: `repeat(${block.cols}, minmax(var(--preview-seat-min-width, 0px), 1fr))` }}
                              >
                                {Array.from({ length: block.rows }).flatMap((_, r) =>
                                  Array.from({ length: block.cols }).map((_, localC) => {
                                    const c = startCol + localC;
                                    const rowLetter = String.fromCharCode(65 + r);
                                    const defaultCode = `${rowLetter}${c + 1}`;
                                    const oldCode = `R${r + 1}C${c + 1}`;
                                    const label = seatLabel(hall.hallNumber, r, c, settings?.seatCodeFormat, hall.cols);
                                    const seat = seatByCoord.get(`${String(hall.id)}:${r}:${c}`) || seatByLabel.get(`${String(hall.id)}:${label}`);
                                    const st = seat?.studentId ? studentsById.get(seat.studentId) : null;
                                    const displayLabel = seat?.seatLabel || label;

                                    const isClassMatch = Boolean(highlightedClassHall && String(highlightedClassHall.hallId) === String(hall.id) && st?.classNumber === highlightedClassHall.classNumber);
                                    const isSearchMatch = Boolean(highlight && st && (String(st.name).toLowerCase().includes(highlight) || String(st.admissionNo).toLowerCase().includes(highlight)));
                                    const isMatch = isSearchMatch || isClassMatch;

                                    const isBlocked = Boolean(seat?.reserved) || reservedList.includes(defaultCode) || reservedList.includes(oldCode) || reservedList.includes(label) || (seat?.seatLabel ? reservedList.includes(seat.seatLabel) : false);

                                    const classColor = st?.classNumber ? settings?.classColors?.[st.classNumber] : undefined;

                                    let bg = "var(--color-seat-empty)";
                                    let color = "var(--color-foreground)";
                                    if (isBlocked) {
                                      bg = "var(--color-seat-reserved)";
                                      color = "white";
                                    } else if (classColor) {
                                      bg = classColor;
                                      color = getContrastTextColor(classColor);
                                    } else if (st?.gender === "M") {
                                      bg = "var(--color-seat-male)";
                                      color = "white";
                                    } else if (st?.gender === "F") {
                                      bg = "var(--color-seat-female)";
                                      color = "white";
                                    }

                                    return (
                                      <div
                                        key={`${r}-${c}`}
                                        className={`seat-cell ${st ? "cursor-pointer" : ""}`}
                                        onClick={() => {
                                          if (st?.classNumber) {
                                            setHighlightedClassHall((prev) =>
                                              prev?.hallId === hall.id && prev?.classNumber === st.classNumber ? null : { hallId: hall.id, classNumber: st.classNumber }
                                            );
                                          }
                                        }}
                                        style={{
                                          backgroundColor: bg,
                                          color,
                                          outline: isMatch ? "2.5px solid var(--color-foreground, #000)" : undefined,
                                        }}
                                        title={st ? `${st.name} (${st.admissionNo}) - Class ${st.classNumber} (${block.name})` : isBlocked ? `${displayLabel} (BLOCKED)` : `${displayLabel} (Empty)`}
                                      >
                                        <div className="w-full">
                                          <div className="text-[9px] opacity-70 font-mono leading-none">{displayLabel}</div>
                                          {st ? (
                                            <>
                                              <div className="font-medium truncate text-[11px] leading-tight mt-0.5">
                                                {formatSeatStudentName(st.name)}
                                              </div>
                                              <div className="text-[9px] opacity-90 font-semibold truncate leading-none mt-0.5">
                                                {st.classNumber} 
                                              </div>
                                            </>
                                          ) : isBlocked ? (
                                            <div className="text-[8px] font-bold uppercase tracking-tight flex items-center justify-center gap-0.5 mt-0.5 text-destructive print:text-black">
                                              <Ban className="h-2.5 w-2.5 shrink-0" />
                                              <span>BLOCKED</span>
                                            </div>
                                          ) : null}
                                        </div>
                                      </div>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  ) : (
                    <div className="preview-seat-grid grid gap-1 sm:gap-1.5 print:gap-1 w-max min-w-full sm:w-full" style={{ gridTemplateColumns: `repeat(${hall.cols}, minmax(var(--preview-seat-min-width, 0px), 1fr))` }}>
                      {Array.from({ length: hall.rows }).flatMap((_, r) =>
                        Array.from({ length: hall.cols }).map((_, c) => {
                          const rowLetter = String.fromCharCode(65 + r);
                          const defaultCode = `${rowLetter}${c + 1}`;
                          const oldCode = `R${r + 1}C${c + 1}`;
                          const label = seatLabel(hall.hallNumber, r, c, settings?.seatCodeFormat, hall.cols);
                          const seat = seatByCoord.get(`${String(hall.id)}:${r}:${c}`) || seatByLabel.get(`${String(hall.id)}:${label}`);
                          const st = seat?.studentId ? studentsById.get(seat.studentId) : null;
                          const displayLabel = seat?.seatLabel || label;
                          
                          const isClassMatch = Boolean(highlightedClassHall && String(highlightedClassHall.hallId) === String(hall.id) && st?.classNumber === highlightedClassHall.classNumber);
                          const isSearchMatch = Boolean(highlight && st && (String(st.name).toLowerCase().includes(highlight) || String(st.admissionNo).toLowerCase().includes(highlight)));
                          const isMatch = isSearchMatch || isClassMatch;

                          const isBlocked = Boolean(seat?.reserved) || reservedList.includes(defaultCode) || reservedList.includes(oldCode) || reservedList.includes(label) || (seat?.seatLabel ? reservedList.includes(seat.seatLabel) : false);

                          const classColor = st?.classNumber ? settings?.classColors?.[st.classNumber] : undefined;

                          let bg = "var(--color-seat-empty)";
                          let color = "var(--color-foreground)";
                          if (isBlocked) {
                            bg = "var(--color-seat-reserved)";
                            color = "white";
                          } else if (classColor) {
                            bg = classColor;
                            color = getContrastTextColor(classColor);
                          } else if (st?.gender === "M") {
                            bg = "var(--color-seat-male)";
                            color = "white";
                          } else if (st?.gender === "F") {
                            bg = "var(--color-seat-female)";
                            color = "white";
                          }

                          return (
                            <div
                              key={`${r}-${c}`}
                              className={`seat-cell ${st ? "cursor-pointer" : ""}`}
                              onClick={() => {
                                if (st?.classNumber) {
                                  setHighlightedClassHall((prev) =>
                                    prev?.hallId === hall.id && prev?.classNumber === st.classNumber ? null : { hallId: hall.id, classNumber: st.classNumber }
                                  );
                                }
                              }}
                              style={{
                                backgroundColor: bg,
                                color,
                                outline: isMatch ? "2.5px solid var(--color-foreground, #000)" : undefined,
                              }}
                              title={st ? `${st.name} (${st.admissionNo}) - Class ${st.classNumber} (Click to highlight class)` : isBlocked ? `${displayLabel} (BLOCKED)` : `${displayLabel} (Empty)`}
                            >
                              <div className="w-full">
                                <div className="text-[9px] opacity-70 font-mono leading-none">{displayLabel}</div>
                                {st ? (
                                  <>
                                    <div className="font-medium truncate text-[11px] leading-tight mt-0.5">
                                      {formatSeatStudentName(st.name)}
                                    </div>
                                    <div className="text-[9px] opacity-90 font-semibold truncate leading-none mt-0.5">
                                      {st.classNumber} ({st.admissionNo})
                                    </div>
                                  </>
                                ) : isBlocked ? (
                                  <div className="text-[8px] font-bold uppercase tracking-tight flex items-center justify-center gap-0.5 mt-0.5 text-destructive print:text-black">
                                    <Ban className="h-2.5 w-2.5 shrink-0" />
                                    <span>BLOCKED</span>
                                  </div>
                                ) : null}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Unified Right-Side Hub Drawer */}
      <Sheet open={isHubOpen} onOpenChange={setIsHubOpen}>
        <SheetContent side="right" className="w-full sm:max-w-xl md:max-w-2xl p-0 flex flex-col no-print bg-background border-l shadow-2xl">
          <SheetHeader className="p-5 pb-3 border-b bg-card">
            <div className="flex items-center justify-between pr-6">
              <div>
                <SheetTitle className="text-lg font-bold flex items-center gap-2 text-foreground">
                  <SlidersHorizontal className="h-5 w-5 text-primary" />
                  <span>Print & Export Hub</span>
                </SheetTitle>
                <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                  Exam: <strong className="text-foreground font-semibold">{exam.name}</strong> · {usedHalls.length} Halls
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto p-5">
            <Tabs value={hubTab} onValueChange={(v: any) => setHubTab(v)} className="w-full">
              <TabsList className="grid grid-cols-3 w-full h-10 p-1 bg-muted/80">
                <TabsTrigger value="duties" className="text-xs gap-1.5 font-semibold">
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Invigilators</span>
                </TabsTrigger>
                <TabsTrigger value="export" className="text-xs gap-1.5 font-semibold">
                  <Download className="h-3.5 w-3.5" />
                  <span>Export Seating</span>
                </TabsTrigger>
                <TabsTrigger value="map" className="text-xs gap-1.5 font-semibold">
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print Map</span>
                </TabsTrigger>
              </TabsList>

              {/* TAB 1: Invigilators / Duty Planner */}
              <TabsContent value="duties" className="mt-4 space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleOpenAutoAssign}
                      className="h-8 text-xs border-emerald-600/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 font-medium cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5 mr-1 text-emerald-600" /> Auto-Assign
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleQuickRandomize}
                      className="h-8 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <Shuffle className="h-3.5 w-3.5 mr-1 text-indigo-500" /> Shuffle
                    </Button>
                  </div>
                  <Button variant="ghost" size="sm" onClick={handleClearDuties} className="h-8 text-xs text-muted-foreground hover:text-destructive cursor-pointer">
                    Clear All
                  </Button>
                </div>

                <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                  {usedHalls.map((hall) => {
                    const assignedIds = exam.invigilatorAssignments?.[hall.id] || [];
                    const assignedTeachers = assignedIds
                      .map((id) => invigilators.find((i) => i.id === id))
                      .filter(Boolean) as Invigilator[];

                    const conflictedTeachers = assignedTeachers.filter((t) => {
                      const conf = getConflictWarning(t.id);
                      return conf && conf.length > 1;
                    });

                    const unassignedTeachers = invigilators.filter(
                      (t) => t.active && !assignedIds.includes(t.id)
                    );

                    return (
                      <div key={hall.id} className="border rounded-lg p-3 bg-muted/10 space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="font-semibold text-xs flex items-center gap-1.5">
                            <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
                            <span>{hall.name}</span>
                            <span className="text-[11px] text-muted-foreground font-normal">
                              ({hall.rows * hall.cols} seats{hall.building ? ` · ${hall.building}` : ""})
                            </span>
                          </div>
                          <Badge variant="outline" className="text-[10px]">
                            {assignedTeachers.length} assigned
                          </Badge>
                        </div>

                        {assignedTeachers.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {assignedTeachers.map((teacher) => {
                              const hasConflict = getConflictWarning(teacher.id);
                              return (
                                <Badge
                                  key={teacher.id}
                                  variant="secondary"
                                  className={`text-xs gap-1 py-0.5 ${
                                    hasConflict && hasConflict.length > 1
                                      ? "bg-amber-100 text-amber-900 border-amber-400 dark:bg-amber-950/50 dark:text-amber-300"
                                      : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200"
                                  }`}
                                >
                                  <UserCheck className="h-3 w-3 text-emerald-600" />
                                  <span>{teacher.name}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveTeacher(hall.id, teacher.id)}
                                    className="hover:text-destructive transition-colors ml-0.5 cursor-pointer"
                                  >
                                    <X className="h-2.5 w-2.5" />
                                  </button>
                                </Badge>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-[11px] text-muted-foreground italic">No invigilator assigned yet.</p>
                        )}

                        {conflictedTeachers.length > 0 && (
                          <div className="p-1.5 rounded bg-destructive/10 border border-destructive/20 text-destructive text-[10px] flex items-start gap-1">
                            <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5" />
                            <span>Conflict: {conflictedTeachers.map((t) => t.name).join(", ")} is booked elsewhere at this time!</span>
                          </div>
                        )}

                        <div className="pt-1">
                          <Select
                            value=""
                            onValueChange={(teacherId) => {
                              if (teacherId) handleAssignTeacher(hall.id, teacherId);
                            }}
                          >
                            <SelectTrigger className="h-7 text-xs">
                              <SelectValue placeholder="+ Assign Teacher..." />
                            </SelectTrigger>
                            <SelectContent>
                              {unassignedTeachers.length === 0 ? (
                                <div className="p-2 text-xs text-muted-foreground text-center">All active teachers assigned</div>
                              ) : (
                                unassignedTeachers.map((t) => (
                                  <SelectItem key={t.id} value={t.id} className="text-xs">
                                    <span>{t.name}</span>
                                    {t.designation ? ` (${t.designation})` : ""}
                                    <span className="text-[10px] text-muted-foreground ml-2">· {dutyCounts[t.id] || 0} duties</span>
                                  </SelectItem>
                                ))
                              )}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 border-t">
                  <Button
                    onClick={downloadDutyRosterPDF}
                    className="w-full gap-1.5 h-9 text-xs font-semibold cursor-pointer bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Download PDF</span>
                  </Button>
                </div>
              </TabsContent>

              {/* TAB 2: Export Seating */}
              <TabsContent value="export" className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Date</Label>
                    <Input
                      type="date"
                      value={exportDate}
                      onChange={(e) => handleDateChange(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Session</Label>
                    <Select value={exportSession} onValueChange={handleSessionChange}>
                      <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Morning">Morning</SelectItem>
                        <SelectItem value="Afternoon">Afternoon</SelectItem>
                        <SelectItem value="Evening">Evening</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Group and Sort by:</Label>
                  <Select value={exportMode} onValueChange={(v: any) => setExportMode(v)}>
                    <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="hall">Hall-based (Group by Hall)</SelectItem>
                      <SelectItem value="class">Class-based (Group by Class)</SelectItem>
                      <SelectItem value="summary-hall">Class Summary (Combined)</SelectItem>
                      <SelectItem value="summary-per-hall">Class Summary (Per Hall)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2 border rounded-lg p-3 bg-muted/10">
                  <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Columns to Include:
                  </Label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {AVAILABLE_COLUMNS.map((col) => (
                      <label key={col.id} className="flex items-center gap-2 cursor-pointer text-xs hover:bg-accent/40 p-1 rounded">
                        <Checkbox
                          checked={selectedColumns.includes(col.id)}
                          onCheckedChange={(checked) => {
                            if (checked) setSelectedColumns([...selectedColumns, col.id]);
                            else setSelectedColumns(selectedColumns.filter((id) => id !== col.id));
                          }}
                        />
                        <span>{col.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Button onClick={exportExcel} className="gap-1.5 h-9 text-xs font-medium cursor-pointer bg-blue-600 hover:bg-blue-700 text-white">
                    <Download className="h-3.5 w-3.5" /> Download Excel
                  </Button>
                  <Button onClick={downloadPDF} className="gap-1.5 h-9 text-xs font-medium cursor-pointer bg-emerald-600 hover:bg-emerald-700 text-white">
                    <FileText className="h-3.5 w-3.5" /> Download PDF
                  </Button>
                </div>
              </TabsContent>

              {/* TAB 3: Print Hall Map */}
              <TabsContent value="map" className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Date</Label>
                    <Input
                      type="date"
                      value={printMapDate}
                      onChange={(e) => handleDateChange(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Session</Label>
                    <Select value={printMapSession} onValueChange={handleSessionChange}>
                      <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Morning">Morning</SelectItem>
                        <SelectItem value="Afternoon">Afternoon</SelectItem>
                        <SelectItem value="Evening">Evening</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="rounded-lg border p-4 bg-muted/20 space-y-2 text-xs">
                  <div className="font-semibold text-foreground flex items-center gap-1.5">
                    <Printer className="h-4 w-4 text-primary" />
                    <span>Print Seating Arrangement Maps</span>
                  </div>
                  <p className="text-muted-foreground leading-relaxed">
                    Sends the formatted visual seating map layout with hall numbers, assigned invigilator names, and class badges directly to your printer or save as PDF.
                  </p>
                  <div className="pt-2 text-[11px] text-muted-foreground flex items-center gap-2">
                    <Badge variant="secondary" className="text-[10px]">{usedHalls.length} Halls Included</Badge>
                    <span>Side-by-side section layout enabled</span>
                  </div>
                </div>

                <Button
                  className="w-full h-10 font-semibold gap-2 cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90 shadow-xs"
                  onClick={downloadHallMapPDF}
                  disabled={isDownloadingMap}
                >
                  <Download className="h-4 w-4" />
                  <span>{isDownloadingMap ? "Preparing PDF…" : "Download Hall Map PDF"}</span>
                </Button>
              </TabsContent>
            </Tabs>
          </div>
        </SheetContent>
      </Sheet>

      {/* Auto-Assign Invigilators Modal with Teacher Selection & Randomizer */}
      <Dialog open={isAutoAssignOpen} onOpenChange={setIsAutoAssignOpen}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden no-print">
          <DialogHeader className="p-5 pb-3 border-b bg-card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <DialogTitle className="text-lg font-semibold flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-emerald-600" />
                  <span>Auto-Assign Invigilators to Halls</span>
                </DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Exam: <span className="font-semibold text-foreground">{exam.name}</span> ({usedHalls.length} Halls)
                </p>
              </div>
              {/* <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => shuffleAndAssign(selectedTeacherIds, teachersPerHall)}
                className="border-emerald-600/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 font-medium shrink-0 self-start sm:self-auto"
                title="Shuffle selected teachers and reassign randomly"
              >
                <Shuffle className="h-3.5 w-3.5 mr-1.5 text-emerald-600" /> Re-shuffle Randomly
              </Button> */}
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* Top configuration */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-muted/30 p-3 rounded-lg border text-xs">
              <div className="flex items-center gap-2">
                <Label className="font-semibold shrink-0">Invigilators per Hall:</Label>
                <Select
                  value={String(teachersPerHall)}
                  onValueChange={(v) => {
                    const num = parseInt(v, 10);
                    setTeachersPerHall(num);
                    shuffleAndAssign(selectedTeacherIds, num);
                  }}
                >
                  <SelectTrigger className="h-8 w-24 text-xs font-medium">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 per hall</SelectItem>
                    <SelectItem value="2">2 per hall</SelectItem>
                    <SelectItem value="3">3 per hall</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-muted-foreground">
                  <strong className="text-foreground font-semibold">{selectedTeacherIds.length}</strong> teachers selected for{" "}
                  <strong className="text-foreground font-semibold">{usedHalls.length}</strong> halls
                </span>
                {selectedTeacherIds.length < usedHalls.length * teachersPerHall && selectedTeacherIds.length > 0 && (
                  <Badge variant="outline" className="text-[10px] text-amber-700 bg-amber-50 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300">
                    Staff will cycle evenly
                  </Badge>
                )}
              </div>
            </div>

            {/* Split view: Left = Teacher Selection, Right = Live Hall Assignment Preview */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* LEFT: Teacher Selection */}
              <div className="space-y-3 flex flex-col">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Available Teachers ({selectedTeacherIds.length}/{invigilators.length})
                  </Label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const allIds = invigilators.map((i) => i.id);
                        setSelectedTeacherIds(allIds);
                        shuffleAndAssign(allIds, teachersPerHall);
                      }}
                      className="text-[11px] text-primary hover:underline font-medium cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-muted-foreground text-xs">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTeacherIds([]);
                        shuffleAndAssign([], teachersPerHall);
                      }}
                      className="text-[11px] text-muted-foreground hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search teacher by name or designation..."
                    value={teacherSearch}
                    onChange={(e) => setTeacherSearch(e.target.value)}
                    className="pl-8 h-8 text-xs"
                  />
                </div>

                <div className="border rounded-lg max-h-[300px] overflow-y-auto divide-y">
                  {filteredTeachersForModal.length === 0 ? (
                    <div className="p-6 text-center text-xs text-muted-foreground">No teachers match search</div>
                  ) : (
                    filteredTeachersForModal.map((teacher) => {
                      const isChecked = selectedTeacherIds.includes(teacher.id);
                      const hasConflict = getConflictWarning(teacher.id);
                      return (
                        <label
                          key={teacher.id}
                          className={`flex items-center justify-between p-2.5 cursor-pointer hover:bg-muted/40 transition-colors text-xs ${
                            isChecked ? "bg-primary/5" : ""
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Checkbox
                              checked={isChecked}
                              onCheckedChange={(checked) => {
                                const nextIds = checked
                                  ? [...selectedTeacherIds, teacher.id]
                                  : selectedTeacherIds.filter((id) => id !== teacher.id);
                                setSelectedTeacherIds(nextIds);
                                shuffleAndAssign(nextIds, teachersPerHall);
                              }}
                            />
                            <div className="truncate">
                              <div className="font-medium text-foreground truncate">{teacher.name}</div>
                              {teacher.designation && (
                                <div className="text-[10px] text-muted-foreground truncate">{teacher.designation}</div>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 ml-2">
                            {hasConflict && hasConflict.length > 1 && (
                              <span title="Assigned to another hall at the same time">
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                              </span>
                            )}
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-normal">
                              {dutyCounts[teacher.id] || 0} duties
                            </Badge>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              {/* RIGHT: Live Hall Allocation Preview */}
              <div className="space-y-3 flex flex-col">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Randomized Hall Allocation Preview
                  </Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => shuffleAndAssign(selectedTeacherIds, teachersPerHall)}
                    className="h-6 text-[11px] text-emerald-600 hover:text-emerald-700 px-2 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" /> Re-shuffle
                  </Button>
                </div>

                <div className="border rounded-lg max-h-[340px] overflow-y-auto divide-y bg-muted/10">
                  {selectedTeacherIds.length === 0 ? (
                    <div className="p-8 text-center text-xs text-muted-foreground space-y-1">
                      <p className="font-medium">No teachers selected</p>
                      <p className="text-[11px]">Select at least one teacher on the left to generate random assignments.</p>
                    </div>
                  ) : (
                    usedHalls.map((hall) => {
                      const assignedTeacherIds = previewAssignments[hall.id] || [];
                      const assignedTeachers = assignedTeacherIds
                        .map((id) => invigilators.find((i) => i.id === id))
                        .filter(Boolean) as Invigilator[];

                      return (
                        <div key={hall.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-medium flex items-center gap-1.5">
                              <Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                              <span className="truncate">{hall.name}</span>
                            </div>
                            <div className="text-[10px] text-muted-foreground ml-5">
                              {hall.rows * hall.cols} seats · {hall.building || "Main"}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap justify-end">
                            {assignedTeachers.length === 0 ? (
                              <Badge variant="destructive" className="text-[10px]">
                                Unassigned
                              </Badge>
                            ) : (
                              assignedTeachers.map((t) => (
                                <Badge
                                  key={t.id}
                                  variant="secondary"
                                  className="bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 text-[11px] font-medium"
                                >
                                  <UserCheck className="h-3 w-3 mr-1 text-emerald-600" />
                                  <span>{t.name}</span>
                                </Badge>
                              ))
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="p-4 border-t bg-muted/20 flex flex-col sm:flex-row items-center justify-between gap-2">
            {/* <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => shuffleAndAssign(selectedTeacherIds, teachersPerHall)}
              className="flex items-center gap-1.5 text-xs w-full sm:w-auto"
            >
              <Shuffle className="h-3.5 w-3.5 text-emerald-600" /> Re-shuffle Randomly
            </Button> */}
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsAutoAssignOpen(false)} className="text-xs">
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleApplyAutoAssign}
                disabled={selectedTeacherIds.length === 0}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Check className="h-3.5 w-3.5" /> Apply Assignments
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="inline-block h-3 w-3 rounded" style={{ backgroundColor: color }} />
      <span>{label}</span>
    </div>
  );
}
