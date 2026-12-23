import { useState, useMemo, useRef } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useEsas } from "@/lib/esas/store";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  CalendarDays,
  Wand2,
  UserCheck,
  Plus,
  Upload,
  Download,
  Trash2,
  Pencil,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Clock,
  Eye,
  RefreshCw,
  Printer,
  Sparkles,
  Users,
  Building2,
  ChevronRight,
  SlidersHorizontal,
  BookOpen,
} from "lucide-react";
import { toast } from "sonner";
import type { TimetableEntry, SessionSlot, Exam, SeatingRules } from "@/lib/esas/types";
import { generateAllPeriodSessions, generateSingleSession, BulkGenerationSummary } from "@/lib/esas/bulk-generator";
import { parseTimetableCSV, generateTimetableTemplateCSV, exportTimetableToCSV } from "@/lib/esas/timetable-import";
import { autoAssignPeriodInvigilators } from "@/lib/esas/invigilator-assigner";
import { useAuth } from "@/components/AuthProvider";
import { openUpgradePlan } from "@/components/UpgradePlanDialog";

export default function ExaminationPage() {
  const { periodId } = useParams<{ periodId: string }>();
  const navigate = useNavigate();
  const {
    examinationPeriods,
    upsertExaminationPeriod,
    students,
    halls,
    exams,
    upsertExam,
    upsertBulkExamsAndPeriod,
    invigilators,
    settings,
    loading,
  } = useEsas();
  const { profile } = useAuth();
  const isFree = profile?.subscriptionPlan === "Free";

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Find current period
  const period = useMemo(() => {
    return examinationPeriods.find((p) => String(p.id) === String(periodId));
  }, [examinationPeriods, periodId]);

  // Timetable entries sorted chronologically
  const sortedTimetable = useMemo(() => {
    if (!period?.timetable) return [];
    return [...period.timetable].sort((a, b) => {
      const dComp = a.date.localeCompare(b.date);
      if (dComp !== 0) return dComp;
      const sMap: Record<string, number> = { Morning: 1, Afternoon: 2, Evening: 3 };
      return (sMap[a.session] || 1) - (sMap[b.session] || 1);
    });
  }, [period]);

  // Map of exam IDs to Exam objects
  const examMap = useMemo(() => {
    const map = new Map<string, Exam>();
    for (const ex of exams) {
      map.set(ex.id, ex);
    }
    return map;
  }, [exams]);

  // Hall map
  const hallMap = useMemo(() => new Map(halls.map((h) => [h.id, h])), [halls]);

  // Invigilator map
  const teacherMap = useMemo(() => new Map(invigilators.map((i) => [i.id, i.name])), [invigilators]);

  // Dialog states
  const [isAddSessionOpen, setIsAddSessionOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimetableEntry | null>(null);
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);

  // Add / Edit Session Form States
  const [sessionDate, setSessionDate] = useState("");
  const [sessionSlot, setSessionSlot] = useState<SessionSlot>("Morning");
  const [sessionSubject, setSessionSubject] = useState("");
  const [sessionSubjectMode, setSessionSubjectMode] = useState<"per_class" | "same">("per_class");
  const [sessionClassSubjects, setSessionClassSubjects] = useState<Record<string, string>>({});
  const [sessionClasses, setSessionClasses] = useState<string[]>([]);
  const [sessionHallMode, setSessionHallMode] = useState<"auto" | "all" | "custom">("auto");
  const [sessionCustomHalls, setSessionCustomHalls] = useState<string[]>([]);

  // Bulk Generation state
  const [isGeneratingAll, setIsGeneratingAll] = useState(false);
  const [lastGenSummary, setLastGenSummary] = useState<BulkGenerationSummary | null>(null);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);

  // Auto-Assign Invigilators Modal State
  const [isAutoAssignOpen, setIsAutoAssignOpen] = useState(false);
  const [avoidConsecutive, setAvoidConsecutive] = useState(true);
  const [maxDutiesPerDay, setMaxDutiesPerDay] = useState(1);
  const [teachersPerHall, setTeachersPerHall] = useState(1);
  const [balanceDuties, setBalanceDuties] = useState(true);
  const [isAssigning, setIsAssigning] = useState(false);

  // CSV Import State
  const [isCsvImportOpen, setIsCsvImportOpen] = useState(false);
  const [csvPreviewRows, setCsvPreviewRows] = useState<TimetableEntry[]>([]);
  const [csvErrors, setCsvErrors] = useState<string[]>([]);

  // Default Rules Modal State
  const [isRulesModalOpen, setIsRulesModalOpen] = useState(false);
  const [periodRules, setPeriodRules] = useState<SeatingRules>({
    sameClass: "never",
    gender: "any",
    fillStrategy: "balance",
    balanceClassesEqually: true,
    direction: "snake",
    leaveAlternate: false,
    priority: "random",
    fixClassSeats: true,
    fixClassSeatsMaxGap: true,
  });

  // These hooks must run on every render, including while remote state is loading.
  const periodHalls = useMemo(() => {
    const pool = period?.hallPool || [];
    if (pool.length > 0) {
      const list = halls.filter((h) => pool.includes(h.id));
      if (list.length > 0) return list;
    }
    return halls;
  }, [halls, period?.hallPool]);

  const sessionStudentsCount = useMemo(() => {
    return students.filter(
      (s) => s.active !== false && sessionClasses.includes(s.classNumber)
    ).length;
  }, [students, sessionClasses]);

  const selectedCustomSeats = useMemo(() => {
    return sessionCustomHalls.reduce((sum, hId) => {
      const h = hallMap.get(hId);
      if (!h) return sum;
      const cap = h.rows * h.cols - (h.reserved?.length || 0);
      return sum + Math.max(0, cap);
    }, 0);
  }, [sessionCustomHalls, hallMap]);

  if (loading) {
    return (
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!period) {
    return (
      <div className="p-12 text-center max-w-md mx-auto space-y-4">
        <AlertCircle className="h-12 w-12 text-amber-500 mx-auto" />
        <h2 className="text-xl font-bold">Examination Period Not Found</h2>
        <p className="text-sm text-muted-foreground">
          The requested examination period could not be found. It may have been deleted.
        </p>
        <Button asChild>
          <Link to="/examination-periods">Go to Examination Periods</Link>
        </Button>
      </div>
    );
  }

  // Calculate dynamic stats
  const totalEntries = sortedTimetable.length;
  const generatedCount = sortedTimetable.filter((t) => t.status === "generated").length;
  const pendingCount = totalEntries - generatedCount;

  // Total students participating in this period
  const totalStudentsInPeriod = students.filter(
    (s) => s.active !== false && period.classNumbers.includes(s.classNumber)
  ).length;

  // Open Add Session Modal
  const handleOpenAddSession = () => {
    if (isFree && (period.timetable?.length || 0) >= 3) {
      toast.error("Free plan limit reached (max 3 exam sessions per period). Please upgrade to add more.", {
        action: { label: "Buy Plan", onClick: () => openUpgradePlan() },
      });
      return;
    }
    setEditingEntry(null);
    setSessionDate(period.startDate || new Date().toISOString().slice(0, 10));
    setSessionSlot("Morning");
    setSessionSubject("");
    setSessionSubjectMode("per_class");
    setSessionClassSubjects({});
    // Default to all period classes
    setSessionClasses([...period.classNumbers]);
    setSessionHallMode("auto");
    setSessionCustomHalls(periodHalls.map((h) => h.id));
    setIsAddSessionOpen(true);
  };

  // Open Edit Session Modal
  const handleOpenEditSession = (entry: TimetableEntry) => {
    setEditingEntry(entry);
    setSessionDate(entry.date);
    setSessionSlot(entry.session);
    setSessionSubject(entry.subject);
    setSessionClasses(entry.classNumbers || []);
    if (entry.classSubjects && Object.keys(entry.classSubjects).length > 0) {
      setSessionSubjectMode("per_class");
      setSessionClassSubjects({ ...entry.classSubjects });
    } else {
      setSessionSubjectMode("same");
      setSessionClassSubjects({});
    }
    setSessionHallMode(entry.hallMode || (entry.hallIds && entry.hallIds.length > 0 ? "custom" : "auto"));
    setSessionCustomHalls(entry.hallIds && entry.hallIds.length > 0 ? [...entry.hallIds] : periodHalls.map((h) => h.id));
    setIsAddSessionOpen(true);
  };

  // Save Session Entry
  const handleSaveSession = () => {
    if (!sessionDate) {
      toast.error("Please pick a date for the exam session");
      return;
    }
    if (sessionClasses.length === 0) {
      toast.error("Please select at least one class writing this exam");
      return;
    }
    if (sessionHallMode === "custom" && sessionCustomHalls.length === 0) {
      toast.error("Please select at least one hall for custom hall mode");
      return;
    }

    if (!editingEntry && isFree && (period.timetable?.length || 0) >= 3) {
      toast.error("Free plan limit reached (max 3 exam sessions per period). Please upgrade to add more.", {
        action: { label: "Buy Plan", onClick: () => openUpgradePlan() },
      });
      return;
    }

    let finalSubject = sessionSubject.trim();
    let finalClassSubjects: Record<string, string> | undefined = undefined;

    if (sessionSubjectMode === "per_class") {
      const enteredValues = Object.entries(sessionClassSubjects)
        .filter(([c, s]) => sessionClasses.includes(c) && s.trim().length > 0);
      
      if (enteredValues.length === 0 && !finalSubject) {
        toast.error("Please enter a subject for the participating classes");
        return;
      }

      finalClassSubjects = {};
      for (const cls of sessionClasses) {
        finalClassSubjects[cls] = sessionClassSubjects[cls]?.trim() || finalSubject || "Exam";
      }

      const uniqueSubjects = Array.from(new Set(Object.values(finalClassSubjects)));
      if (!finalSubject || finalSubject === "Exam Session") {
        finalSubject = uniqueSubjects.join(", ");
      }
    } else {
      if (!finalSubject) {
        toast.error("Please enter a subject name (e.g. Mathematics)");
        return;
      }
      finalClassSubjects = {};
      for (const cls of sessionClasses) {
        finalClassSubjects[cls] = finalSubject;
      }
    }

    const effectiveHallIds =
      sessionHallMode === "custom"
        ? sessionCustomHalls
        : sessionHallMode === "all"
        ? periodHalls.map((h) => h.id)
        : undefined;

    const updatedEntry: TimetableEntry = {
      id: editingEntry?.id || `tt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: sessionDate,
      session: sessionSlot,
      subject: finalSubject,
      classSubjects: finalClassSubjects,
      classNumbers: sessionClasses,
      hallMode: sessionHallMode,
      hallIds: effectiveHallIds,
      status: editingEntry ? editingEntry.status : "pending",
      examId: editingEntry?.examId,
    };

    let updatedExams: Exam[] = [];
    if (editingEntry?.examId && examMap.has(editingEntry.examId)) {
      const existingExam = examMap.get(editingEntry.examId)!;
      const res = generateSingleSession(updatedEntry, period, students, halls, existingExam, settings?.seatCodeFormat);
      if (res.exam) {
        updatedExams.push(res.exam);
        updatedEntry.status = "generated";
        updatedEntry.hallIds = res.exam.hallIds;
      }
    }

    const nextTimetable = editingEntry
      ? period.timetable.map((t) => (t.id === editingEntry.id ? updatedEntry : t))
      : [...period.timetable, updatedEntry];

    const updatedPeriod = {
      ...period,
      timetable: nextTimetable,
      updatedAt: Date.now(),
    };

    if (updatedExams.length > 0) {
      upsertBulkExamsAndPeriod(updatedExams, updatedPeriod);
    } else {
      upsertExaminationPeriod(updatedPeriod);
    }

    setIsAddSessionOpen(false);
    toast.success(editingEntry ? "Session updated" : "Session added to timetable");
  };

  // Delete Session Entry
  const handleDeleteSession = () => {
    if (!deletingEntryId) return;
    const nextTimetable = period.timetable.filter((t) => t.id !== deletingEntryId);
    upsertExaminationPeriod({
      ...period,
      timetable: nextTimetable,
      updatedAt: Date.now(),
    });
    setDeletingEntryId(null);
    toast.success("Session removed from timetable");
  };

  // Open & Save Period Default Rules
  const handleOpenRulesModal = () => {
    if (period) {
      setPeriodRules({ ...period.defaultRules });
      setIsRulesModalOpen(true);
    }
  };

  const handleSavePeriodRules = () => {
    if (!period) return;
    upsertExaminationPeriod({
      ...period,
      defaultRules: periodRules,
      updatedAt: Date.now(),
    });
    setIsRulesModalOpen(false);
    toast.success("Default seating rules updated for this period");
  };

  // Run Bulk "Generate All Seating"
  const handleGenerateAll = (forceAll: boolean = false) => {
    if (period.timetable.length === 0) {
      toast.error("Your timetable is empty. Add sessions before generating seating.");
      return;
    }

    setIsGeneratingAll(true);
    setTimeout(() => {
      try {
        const output = generateAllPeriodSessions(period, students, halls, exams, {
          forceRegenerateAll: forceAll,
          formatStr: settings?.seatCodeFormat,
        });

        // Save generated exams and updated period atomically
        upsertBulkExamsAndPeriod(output.createdOrUpdatedExams, output.updatedPeriod);

        setLastGenSummary(output.summary);
        setIsSummaryOpen(true);
        toast.success(
          `Bulk generation complete: ${output.summary.success} successful, ${output.summary.warnings} with warnings`
        );
      } catch (err: any) {
        toast.error(`Generation failed: ${err?.message || "Unknown error"}`);
      } finally {
        setIsGeneratingAll(false);
      }
    }, 250);
  };

  // Single session regenerate
  const handleGenerateSingle = (entry: TimetableEntry) => {
    const existing = entry.examId ? examMap.get(entry.examId) : undefined;
    const res = generateSingleSession(entry, period, students, halls, existing, settings?.seatCodeFormat);

    if (res.status === "error") {
      toast.error(res.message || "Failed to generate session");
      return;
    }

    if (res.exam) {
      const updatedTimetable = period.timetable.map((t) =>
        t.id === entry.id
          ? {
              ...t,
              status: "generated" as const,
              examId: res.exam!.id,
              hallIds: res.exam!.hallIds,
              error: undefined,
            }
          : t
      );
      const updatedPeriod = {
        ...period,
        timetable: updatedTimetable,
        updatedAt: Date.now(),
      };
      upsertBulkExamsAndPeriod([res.exam], updatedPeriod);
      toast.success(`${entry.subject} seating generated (${res.seatedCount} seated)`);
    }
  };

  // Run Auto-Assign Invigilators
  const handleAutoAssignInvigilators = () => {
    if (invigilators.length === 0) {
      toast.error("No invigilators found. Add teachers in the Invigilators tab first.");
      return;
    }

    // Get all generated exams for this period
    const periodExams = sortedTimetable
      .map((t) => (t.examId ? examMap.get(t.examId) : undefined))
      .filter((ex): ex is Exam => !!ex);

    if (periodExams.length === 0) {
      toast.error("Please generate seating arrangements first before assigning invigilators.");
      return;
    }

    const isReassignment = periodExams.some((exam) =>
      Object.values(exam.invigilatorAssignments || {}).some((teacherIds) => teacherIds.length > 0)
    );
    const examsForAssignment = periodExams.map((exam) => ({
      ...exam,
      invigilatorAssignments: {},
    }));
    const assignmentPool = [...invigilators];
    for (let i = assignmentPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [assignmentPool[i], assignmentPool[j]] = [assignmentPool[j], assignmentPool[i]];
    }

    setIsAssigning(true);
    setTimeout(() => {
      try {
        const result = autoAssignPeriodInvigilators(examsForAssignment, assignmentPool, halls, {
          avoidConsecutiveDuties: avoidConsecutive,
          maxDutiesPerDay,
          teachersPerHall,
          balanceDuties,
        });

        upsertBulkExamsAndPeriod(result.updatedExams);

        setIsAutoAssignOpen(false);

        if (result.unassignedHalls.length > 0) {
          toast.warning(
            `${isReassignment ? "Reassigned" : "Assigned"} ${result.totalAssignments} duties. ${result.unassignedHalls.length} halls need more teachers!`
          );
        } else {
          toast.success(`${isReassignment ? "Reassigned" : "Assigned"} ${result.totalAssignments} duties across all sessions fairly!`);
        }
      } catch (err: any) {
        toast.error(`Auto-assignment error: ${err?.message || "Unknown error"}`);
      } finally {
        setIsAssigning(false);
      }
    }, 200);
  };

  // Handle CSV file upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = evt.target?.result as string;
      const { entries, errors } = parseTimetableCSV(text, period.classNumbers);
      setCsvPreviewRows(entries);
      setCsvErrors(errors);
      setIsCsvImportOpen(true);
      if (fileInputRef.current) fileInputRef.current.value = "";
    };
    reader.readAsText(file);
  };

  // Confirm CSV Import
  const handleConfirmCsvImport = () => {
    if (csvPreviewRows.length === 0) return;
    if (isFree && (period.timetable?.length || 0) + csvPreviewRows.length > 3) {
      toast.error(
        `Free plan allows maximum 3 exam sessions per period (you currently have ${period.timetable?.length || 0}). Cannot import ${csvPreviewRows.length} sessions. Please upgrade.`,
        {
          action: { label: "Buy Plan", onClick: () => openUpgradePlan() },
        }
      );
      return;
    }
    const nextTimetable = [...period.timetable, ...csvPreviewRows];
    upsertExaminationPeriod({
      ...period,
      timetable: nextTimetable,
      updatedAt: Date.now(),
    });
    setIsCsvImportOpen(false);
    toast.success(`Imported ${csvPreviewRows.length} exam sessions into timetable`);
  };

  // Download template CSV
  const handleDownloadTemplate = () => {
    const csvStr = generateTimetableTemplateCSV(period.classNumbers);
    const blob = new Blob([csvStr], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${period.name.replace(/\s+/g, "_")}_timetable_template.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV template downloaded");
  };

  // Export timetable CSV
  const handleExportCSV = () => {
    const csvStr = exportTimetableToCSV(period.timetable);
    const blob = new Blob([csvStr], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${period.name.replace(/\s+/g, "_")}_timetable.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Timetable exported to CSV");
  };

  const toggleSessionClass = (cls: string) => {
    setSessionClasses((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
    );
  };

  const toggleSessionCustomHall = (hallId: string) => {
    setSessionCustomHalls((prev) =>
      prev.includes(hallId) ? prev.filter((h) => h !== hallId) : [...prev, hallId]
    );
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Breadcrumb / Back */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Link to="/examination-periods" className="hover:text-foreground flex items-center gap-1">
          <ArrowLeft className="h-3.5 w-3.5" /> Examination Periods
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-semibold text-foreground">{period.name}</span>
      </div>

      {/* Free Plan Usage Banner */}
      {isFree && (
        <div className="flex items-center justify-between p-3 rounded-lg border bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <span>
              Free plan limit: <strong>{period.timetable?.length || 0}/3</strong> exam sessions used in this period. Upgrade to Premium for unlimited exam sessions.
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/50"
            onClick={() => openUpgradePlan()}
          >
            Upgrade Plan
          </Button>
        </div>
      )}

      {/* Control Center Hero Banner */}
      <Card className="border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 via-background to-background shadow-sm">
        <CardContent className="p-6 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight">{period.name}</h1>
                {/* <Badge className="bg-emerald-600 text-white hover:bg-emerald-700">
                  Control Center
                </Badge> */}
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 mt-2.5 text-xs text-muted-foreground">
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20 font-medium shadow-2xs">
                  <CalendarDays className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span>{period.startDate} to {period.endDate}</span>
                </div>

                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-card text-foreground border shadow-2xs font-medium">
                  <BookOpen className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span>{period.classNumbers.length} Classes</span>
                  <span className="text-muted-foreground font-normal text-[11px]">
                    ({period.classNumbers.map((c) => `${c}`).join(", ")})
                  </span>
                </div>

                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-card text-foreground border shadow-2xs font-medium">
                  <Users className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                  <span>{totalStudentsInPeriod} Total Students</span>
                </div>
              </div>
            </div>

            {/* Main Action Buttons */}
            <div className="flex flex-wrap items-center justify-start sm:justify-end gap-2.5 lg:ml-auto">
              <Button
                onClick={() => handleGenerateAll(false)}
                disabled={isGeneratingAll || totalEntries === 0}
                size="lg"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-md gap-2"
              >
                {isGeneratingAll ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4" />
                )}
                {isGeneratingAll ? "Generating Seating..." : "Generate All Seating"}
              </Button>

              <Button
                onClick={() => setIsAutoAssignOpen(true)}
                disabled={totalEntries === 0}
                variant="outline"
                size="lg"
                className="border-emerald-600/30 text-emerald-800 hover:bg-emerald-50 gap-2 font-medium"
              >
                <UserCheck className="h-4 w-4 text-emerald-600" />
                Auto-Assign Invigilators
              </Button>

              <Button
                onClick={handleOpenRulesModal}
                variant="outline"
                size="lg"
                className="border-border text-foreground hover:bg-muted gap-2 font-medium"
              >
                <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
                Default Rules
              </Button>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t">
            <div className="bg-card p-3 rounded-lg border shadow-xs">
              <div className="text-xs text-muted-foreground">Total Sessions</div>
              <div className="text-xl font-bold mt-0.5">{totalEntries}</div>
            </div>
            <div className="bg-card p-3 rounded-lg border shadow-xs">
              <div className="text-xs text-muted-foreground">Seating Status</div>
              <div className="text-xl font-bold text-emerald-700 mt-0.5">
                {generatedCount} <span className="text-xs font-normal text-muted-foreground">/ {totalEntries} generated</span>
              </div>
            </div>
            <div className="bg-card p-3 rounded-lg border shadow-xs">
              <div className="text-xs text-muted-foreground">Hall Pool</div>
              <div className="text-xl font-bold mt-0.5">
                {period.hallPool.length} <span className="text-xs font-normal text-muted-foreground">halls available</span>
              </div>
            </div>
            <div className="bg-card p-3 rounded-lg border shadow-xs">
              <div className="text-xs text-muted-foreground">Invigilators</div>
              <div className="text-xl font-bold mt-0.5">
                {invigilators.length} <span className="text-xs font-normal text-muted-foreground">staff</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Timetable Section */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Examination Timetable</h2>
            <p className="text-xs text-muted-foreground">
              Define the schedule of exams, participating classes for each session, and room allocation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="file"
              ref={fileInputRef}
              accept=".csv"
              onChange={handleFileUpload}
              className="hidden"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (isFree && (period.timetable?.length || 0) >= 3) {
                  toast.error("Free plan limit reached (max 3 exam sessions per period). Please upgrade to import more.", {
                    action: { label: "Buy Plan", onClick: () => openUpgradePlan() },
                  });
                  return;
                }
                fileInputRef.current?.click();
              }}
              className="text-xs gap-1.5"
            >
              <Upload className="h-3.5 w-3.5" /> Import CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadTemplate}
              className="text-xs gap-1.5"
            >
              <Download className="h-3.5 w-3.5" /> Sample CSV
            </Button>
            {/* <Button
              variant="outline"
              size="sm"
              onClick={handleExportCSV}
              disabled={totalEntries === 0}
              className="text-xs gap-1.5"
            >
              <Download className="h-3.5 w-3.5" /> Export Timetable
            </Button> */}
            <Button
              onClick={handleOpenAddSession}
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" /> Add Exam Session
            </Button>
          </div>
        </div>

        {/* Timetable Table */}
        {sortedTimetable.length === 0 ? (
          <Card className="border-dashed border-2 p-12 text-center">
            <div className="flex flex-col items-center justify-center space-y-3 max-w-sm mx-auto">
              <CalendarDays className="h-10 w-10 text-muted-foreground" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold">Timetable is Empty</h3>
                <p className="text-xs text-muted-foreground">
                  Add exam sessions manually or upload your timetable using the CSV template.
                </p>
              </div>
              <div className="flex gap-2">
                <Button onClick={handleOpenAddSession} size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white">
                  <Plus className="mr-1.5 h-3.5 w-3.5" /> Add First Session
                </Button>
                <Button
                  onClick={() => {
                    if (isFree && (period.timetable?.length || 0) >= 3) {
                      toast.error("Free plan limit reached (max 3 exam sessions per period). Please upgrade to import more.", {
                        action: { label: "Buy Plan", onClick: () => openUpgradePlan() },
                      });
                      return;
                    }
                    fileInputRef.current?.click();
                  }}
                  variant="outline"
                  size="sm"
                >
                  Import Time Table CSV
                </Button>
              </div>
            </div>
          </Card>
        ) : (
          <div className="border rounded-xl bg-card overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/60 text-muted-foreground border-b uppercase font-semibold text-[10px] tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Session</th>
                    <th className="py-3 px-4">Subject</th>
                    <th className="py-3 px-4">Students</th>
                    <th className="py-3 px-4">Halls & Invigilators</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {sortedTimetable.map((entry) => {
                    const exam = entry.examId ? examMap.get(entry.examId) : undefined;
                    const participatingClasses = entry.classNumbers.filter((classNumber) =>
                      period.classNumbers.includes(classNumber) &&
                      students.some((student) => student.active !== false && student.classNumber === classNumber)
                    );
                    const studentCount = students.filter(
                      (s) => s.active !== false && participatingClasses.includes(s.classNumber)
                    ).length;

                    // Assigned halls
                    const assignedHallIds = exam?.hallIds || entry.hallIds || [];

                    const isGenerated = entry.status === "generated" && !!exam;
                    const hasError = entry.status === "error";

                    return (
                      <tr key={entry.id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-3 px-4 font-medium whitespace-nowrap">
                          {entry.date}
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            variant="secondary"
                            className={
                              entry.session === "Morning"
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : "bg-blue-50 text-blue-800 border-blue-200"
                            }
                          >
                            {entry.session}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 font-semibold text-foreground">
                          {participatingClasses.length === 0 ? (
                            <span className="font-normal text-muted-foreground">No participating students</span>
                          ) : entry.classSubjects && Object.keys(entry.classSubjects).length > 0 ? (
                            <div className="space-y-1.5 py-0.5 max-w-sm">
                              {participatingClasses.map((c) => {
                                const sub = entry.classSubjects?.[c] || entry.subject;
                                return (
                                  <div key={c} className="flex items-center gap-1.5 text-xs">
                                    <span className="font-semibold text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0 border border-border/60">
                                      Class {c}
                                    </span>
                                    <span className="font-medium text-foreground truncate">{sub}</span>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 text-xs">
                              <span className="font-semibold text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0 border border-border/60">
                                Class {participatingClasses.join(", ")}
                              </span>
                              <span className="font-medium text-foreground">{entry.subject}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-medium">
                          {studentCount}
                        </td>
                        <td className="py-3 px-4">
                          {assignedHallIds.length > 0 ? (
                            <div className="space-y-1.5 py-0.5 max-w-md">
                              {assignedHallIds.map((hid) => {
                                const hall = hallMap.get(hid);
                                const hallLabel = hall?.name || (hall?.hallNumber ? `Hall ${hall.hallNumber}` : hid);
                                const assignedTeacherIds = exam?.invigilatorAssignments?.[hid] || [];
                                const teacherNames = assignedTeacherIds
                                  .map((tid) => teacherMap.get(tid))
                                  .filter(Boolean)
                                  .join(", ");

                                return (
                                  <div key={hid} className="flex items-center gap-1.5 text-xs">
                                    <span className="font-semibold text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0 border border-border/60 flex items-center gap-1">
                                      <Building2 className="h-3 w-3 text-muted-foreground" />
                                      {hallLabel}
                                    </span>
                                    {teacherNames ? (
                                      <span className="font-medium text-foreground truncate" title={teacherNames}>
                                        {teacherNames}
                                      </span>
                                    ) : (
                                      <span className="text-muted-foreground text-[11px] italic">
                                        Unassigned
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-muted-foreground italic text-xs">
                              Auto-pick on generation
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {isGenerated ? (
                            <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/40 border-0 flex items-center gap-1 w-fit">
                              <CheckCircle2 className="h-3 w-3" /> Ready
                            </Badge>
                          ) : hasError ? (
                            <Badge variant="destructive" className="flex items-center gap-1 w-fit" title={entry.error}>
                              <AlertTriangle className="h-3 w-3" /> Error
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-amber-700 bg-amber-50 w-fit">
                              Pending
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {isGenerated ? (
                              <>
                                <Button asChild variant="outline" size="sm" className="h-7 text-xs px-2">
                                  <Link to={`/preview/${exam!.id}`}>
                                    <Eye className="h-3 w-3 mr-1" /> View Seating
                                  </Link>
                                </Button>
                                {/* <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                  title="Regenerate this session"
                                  onClick={() => handleGenerateSingle(entry)}
                                >
                                  <RefreshCw className="h-3 w-3" />
                                </Button> */}
                              </>
                            ) : (
                              <Button
                                size="sm"
                                onClick={() => handleGenerateSingle(entry)}
                                className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white px-2.5"
                              >
                                <Wand2 className="h-3 w-3 mr-1" /> Generate
                              </Button>
                            )}

                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              onClick={() => handleOpenEditSession(entry)}
                            >
                              <Pencil className="h-3 w-3" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-red-500 hover:text-red-700 hover:bg-red-50"
                              onClick={() => setDeletingEntryId(entry.id)}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Session Drawer */}
      <Sheet open={isAddSessionOpen} onOpenChange={setIsAddSessionOpen}>
        <SheetContent side="right" className="sm:max-w-xl w-full flex flex-col p-0 overflow-hidden">
          <SheetHeader className="p-6 pb-4 border-b bg-card">
            <SheetTitle className="text-lg font-semibold flex items-center gap-2">
              <Plus className="h-5 w-5 text-emerald-600" />
              <span>{editingEntry ? "Edit Exam Session" : "Add Exam Session"}</span>
            </SheetTitle>
            <SheetDescription className="text-xs">
              Configure date, session slot, participating classes, and subjects.
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sDate" className="text-xs font-semibold">Exam Date</Label>
                <Input
                  id="sDate"
                  type="date"
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sSlot" className="text-xs font-semibold">Session Slot</Label>
                <Select value={sessionSlot} onValueChange={(v) => setSessionSlot(v as SessionSlot)}>
                  <SelectTrigger id="sSlot" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Morning">Morning</SelectItem>
                    <SelectItem value="Afternoon">Afternoon</SelectItem>
                    <SelectItem value="Evening">Evening</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Participating Classes Checkbox grid */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-semibold">Classes Writing This Exam</Label>
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    className="text-primary hover:underline font-medium cursor-pointer"
                    onClick={() => setSessionClasses([...period.classNumbers])}
                  >
                    Select All
                  </button>
                  <span className="text-muted-foreground">•</span>
                  <button
                    type="button"
                    className="text-muted-foreground hover:underline font-medium cursor-pointer"
                    onClick={() => setSessionClasses([])}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-40 overflow-y-auto p-2.5 border rounded-lg bg-muted/20">
                {period.classNumbers.map((cls) => {
                  const isChecked = sessionClasses.includes(cls);
                  return (
                    <label
                      key={cls}
                      className={`flex items-center gap-2 p-2 rounded-md cursor-pointer text-xs border transition-colors ${
                        isChecked
                          ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                          : "border-transparent hover:bg-muted"
                      }`}
                    >
                      <Checkbox
                        checked={isChecked}
                        onCheckedChange={() => toggleSessionClass(cls)}
                      />
                      <span>Class {cls}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Subject Configuration: Per-Class vs Same */}
            <div className="space-y-3 p-3.5 rounded-lg border bg-muted/20">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <Label className="text-sm font-semibold">Subject / Paper</Label>
                  <p className="text-[11px] text-muted-foreground">
                    Set papers for the classes writing during this session
                  </p>
                </div>
                <div className="flex items-center bg-background border p-0.5 rounded-lg text-xs">
                  <button
                    type="button"
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      sessionSubjectMode === "per_class"
                        ? "bg-emerald-600 text-white font-medium shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    onClick={() => setSessionSubjectMode("per_class")}
                  >
                    Different per Class
                  </button>
                  <button
                    type="button"
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      sessionSubjectMode === "same"
                        ? "bg-emerald-600 text-white font-medium shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    onClick={() => setSessionSubjectMode("same")}
                  >
                    Same for All
                  </button>
                </div>
              </div>

              {sessionSubjectMode === "same" ? (
                <div className="space-y-1.5 pt-1">
                  <Label htmlFor="sSubject" className="text-xs text-muted-foreground">Subject Name</Label>
                  <Input
                    id="sSubject"
                    value={sessionSubject}
                    onChange={(e) => setSessionSubject(e.target.value)}
                    placeholder="e.g. Mathematics, English Language, Science"
                    className="h-9 text-xs"
                  />
                </div>
              ) : (
                <div className="space-y-2 pt-1">
                  {sessionClasses.length === 0 ? (
                    <div className="p-3 text-center text-xs text-amber-700 bg-amber-50 rounded-md border border-amber-200">
                      Select classes above to set their individual subjects
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {sessionClasses.map((cls) => (
                        <div key={cls} className="flex items-center gap-2">
                          <span className="w-20 shrink-0 text-xs font-semibold px-2.5 py-1.5 rounded-md bg-muted text-foreground text-center border">
                            Class {cls}
                          </span>
                          <Input
                            value={sessionClassSubjects[cls] || ""}
                            onChange={(e) =>
                              setSessionClassSubjects((prev) => ({
                                ...prev,
                                [cls]: e.target.value,
                              }))
                            }
                            placeholder={`e.g. ${cls === "1" ? "Fiqh" : cls === "2" ? "Hadith" : cls === "3" ? "Thafseer" : "Mathematics"}`}
                            className="h-8 text-xs flex-1"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Examination Halls Selection */}
            <div className="space-y-3 p-3.5 rounded-lg border bg-muted/20">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <Label className="text-sm font-semibold flex items-center gap-1.5">
                    <Building2 className="h-4 w-4 text-emerald-600" />
                    <span>Examination Halls</span>
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Choose which halls to allocate for this session
                  </p>
                </div>
                <div className="flex items-center bg-background border p-0.5 rounded-lg text-xs">
                  <button
                    type="button"
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      sessionHallMode === "auto"
                        ? "bg-emerald-600 text-white font-medium shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    onClick={() => setSessionHallMode("auto")}
                  >
                    Auto-Select
                  </button>
                  <button
                    type="button"
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      sessionHallMode === "all"
                        ? "bg-emerald-600 text-white font-medium shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    onClick={() => setSessionHallMode("all")}
                  >
                    All Halls
                  </button>
                  <button
                    type="button"
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      sessionHallMode === "custom"
                        ? "bg-emerald-600 text-white font-medium shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    onClick={() => {
                      setSessionHallMode("custom");
                      if (sessionCustomHalls.length === 0) {
                        setSessionCustomHalls(periodHalls.map((h) => h.id));
                      }
                    }}
                  >
                    Custom Selected
                  </button>
                </div>
              </div>

              {sessionHallMode === "auto" && (
                <div className="text-xs text-muted-foreground bg-background p-2.5 rounded-md border">
                  The system will automatically select the fewest optimal halls from the pool ({periodHalls.length} available) based on student enrollment.
                </div>
              )}

              {sessionHallMode === "all" && (
                <div className="text-xs text-muted-foreground bg-background p-2.5 rounded-md border">
                  Every hall configured in this examination period ({periodHalls.length} halls) will be included.
                </div>
              )}

              {sessionHallMode === "custom" && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">
                      Selected: {sessionCustomHalls.length} of {periodHalls.length} halls (
                      {selectedCustomSeats} seats capacity for {sessionStudentsCount} students)
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="text-primary hover:underline font-medium cursor-pointer"
                        onClick={() => setSessionCustomHalls(periodHalls.map((h) => h.id))}
                      >
                        Select All
                      </button>
                      <span className="text-muted-foreground">•</span>
                      <button
                        type="button"
                        className="text-muted-foreground hover:underline font-medium cursor-pointer"
                        onClick={() => setSessionCustomHalls([])}
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 border rounded-lg bg-background">
                    {periodHalls.map((hall) => {
                      const isChecked = sessionCustomHalls.includes(hall.id);
                      const capacity = hall.rows * hall.cols - (hall.reserved?.length || 0);
                      return (
                        <label
                          key={hall.id}
                          className={`flex items-center justify-between gap-2 p-2 rounded-md cursor-pointer text-xs border transition-colors ${
                            isChecked
                              ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                              : "border-transparent hover:bg-muted"
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <Checkbox
                              checked={isChecked}
                              onCheckedChange={() => toggleSessionCustomHall(hall.id)}
                            />
                            <span className="truncate">{hall.name || hall.hallNumber || hall.id}</span>
                          </div>
                          <span className="text-[11px] text-muted-foreground shrink-0 font-normal">
                            {hall.rows}×{hall.cols} ({capacity} seats)
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          <SheetFooter className="p-4 border-t bg-card flex flex-row items-center justify-end gap-2">
            <Button variant="outline" onClick={() => setIsAddSessionOpen(false)} className="h-9 text-xs">
              Cancel
            </Button>
            <Button onClick={handleSaveSession} className="bg-emerald-600 hover:bg-emerald-700 text-white h-9 text-xs font-semibold">
              {editingEntry ? "Save Changes" : "Add to Timetable"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Auto-Assign Invigilators Modal */}
      <Dialog open={isAutoAssignOpen} onOpenChange={setIsAutoAssignOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-emerald-600" />
              Auto-Assign Invigilators
            </DialogTitle>
            {/* <DialogDescription>
              Fairly distribute teachers across all generated exam rooms with automatic conflict detection.
            </DialogDescription> */}
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="p-3 bg-muted/40 rounded-lg space-y-1">
              <div className="font-semibold text-foreground">Available Invigilators: {invigilators.length}</div>
              {/* <p className="text-muted-foreground">
                Examie will ensure teachers with the fewest duties are selected first, preventing duty overload.
              </p> */}
            </div>

            <div className="space-y-3">
              {/* <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium">Avoid Consecutive Duties</div>
                  <div className="text-muted-foreground text-[11px]">
                    Don't assign same teacher to Morning & Afternoon on the same day
                  </div>
                </div>
                <Switch checked={avoidConsecutive} onCheckedChange={setAvoidConsecutive} />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium">Balance Duties Evenly</div>
                  <div className="text-muted-foreground text-[11px]">
                    Cycle duty counts so workload is shared equally
                  </div>
                </div>
                <Switch checked={balanceDuties} onCheckedChange={setBalanceDuties} />
              </div> */}

              <div className="space-y-1.5 pt-1">
                <Label htmlFor="maxDuties">Max Duties Per Teacher Per Day</Label>
                <Select
                  value={String(maxDutiesPerDay)}
                  onValueChange={(v) => setMaxDutiesPerDay(parseInt(v, 10))}
                >
                  <SelectTrigger id="maxDuties">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 Duty Per Day (Recommended)</SelectItem>
                    <SelectItem value="2">Up to 2 Duties Per Day</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tPerHall">Teachers Per Exam Hall</Label>
                <Select
                  value={String(teachersPerHall)}
                  onValueChange={(v) => setTeachersPerHall(parseInt(v, 10))}
                >
                  <SelectTrigger id="tPerHall">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 Invigilator Per Hall</SelectItem>
                    <SelectItem value="2">2 Invigilators Per Hall</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAutoAssignOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAutoAssignInvigilators}
              disabled={isAssigning}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isAssigning ? "Assigning..." : "Assign Duties Across All Sessions"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CSV Import Preview Modal */}
      <Dialog open={isCsvImportOpen} onOpenChange={setIsCsvImportOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Import Timetable Preview</DialogTitle>
            <DialogDescription>
              Found {csvPreviewRows.length} sessions from your CSV file. Review before adding to timetable.
            </DialogDescription>
          </DialogHeader>

          {csvErrors.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-600" /> Issues detected in CSV:
              </div>
              <ul className="list-disc list-inside space-y-0.5">
                {csvErrors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="border rounded-md overflow-hidden max-h-72 overflow-y-auto text-xs">
            <table className="w-full text-left">
              <thead className="bg-muted text-muted-foreground border-b uppercase font-semibold text-[10px]">
                <tr>
                  <th className="p-2">Date</th>
                  <th className="p-2">Session</th>
                  {/* <th className="p-2">Subject</th> */}
                  <th className="p-2">Classes</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {csvPreviewRows.map((r, i) => (
                  <tr key={i} className="hover:bg-muted/30">
                    <td className="p-2 font-medium">{r.date}</td>
                    <td className="p-2">{r.session}</td>
                    {/* <td className="p-2 font-semibold">{r.subject}</td> */}
                    <td className="p-2">{r.classNumbers.join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCsvImportOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleConfirmCsvImport}
              disabled={csvPreviewRows.length === 0}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              Add {csvPreviewRows.length} Sessions to Timetable
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Generation Summary Modal */}
      <Dialog open={isSummaryOpen} onOpenChange={setIsSummaryOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-emerald-600" />
              Generation Summary
            </DialogTitle>
            <DialogDescription>
              Bulk seating generation process has completed.
            </DialogDescription>
          </DialogHeader>

          {lastGenSummary && (
            <div className="space-y-4 py-2 text-xs">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900">
                  <div className="text-xl font-bold">{lastGenSummary.success}</div>
                  <div className="text-[11px]">Ready ✓</div>
                </div>
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
                  <div className="text-xl font-bold">{lastGenSummary.warnings}</div>
                  <div className="text-[11px]">Warnings ⚠</div>
                </div>
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-900">
                  <div className="text-xl font-bold">{lastGenSummary.errors}</div>
                  <div className="text-[11px]">Errors ❌</div>
                </div>
              </div>

              <div className="p-3 bg-muted/40 rounded-lg space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Students Seated:</span>
                  <span className="font-semibold">{lastGenSummary.seatedCount}</span>
                </div>
                {lastGenSummary.unallocatedCount > 0 && (
                  <div className="flex justify-between text-amber-700 font-medium">
                    <span>Unallocated (Capacity Crunch):</span>
                    <span>{lastGenSummary.unallocatedCount}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button onClick={() => setIsSummaryOpen(false)} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white">
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deletingEntryId} onOpenChange={() => setDeletingEntryId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Exam Session?</AlertDialogTitle>
            <AlertDialogDescription>
              This will delete this session from the timetable. Any generated seating arrangement will also be unlinked.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteSession} className="bg-red-600 hover:bg-red-700 text-white">
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Default Seating Rules Dialog */}
      <Dialog open={isRulesModalOpen} onOpenChange={setIsRulesModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <SlidersHorizontal className="h-5 w-5 text-emerald-600" />
              Default Seating Rules
            </DialogTitle>
            <DialogDescription>
              These rules are used by default when generating seating arrangements across all sessions in this period.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="grid gap-3 sm:grid-cols-2 p-3 bg-muted/20 border rounded-lg">
              <div className="space-y-1">
                <Label className="text-xs font-medium">Same Class Students</Label>
                <Select
                  value={periodRules.sameClass}
                  onValueChange={(v) => setPeriodRules({ ...periodRules, sameClass: v as any })}
                >
                  <SelectTrigger className="h-8 text-xs bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="never">Never adjacent (Bench aware)</SelectItem>
                    <SelectItem value="gap">One seat gap</SelectItem>
                    {periodRules.sameClass === "sameRow" && <SelectItem value="sameRow" disabled>Same row (previously selected)</SelectItem>}
                    <SelectItem value="any">No restriction</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-medium">Fill Strategy</Label>
                <Select
                  value={periodRules.fillStrategy === "balance-class" ? "balance" : (periodRules.fillStrategy || "balance")}
                  onValueChange={(v) => setPeriodRules({ ...periodRules, fillStrategy: v as any })}
                >
                  <SelectTrigger className="h-8 text-xs bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="balance">Balance across halls (Default)</SelectItem>
                    <SelectItem value="fill">Fill hall completely</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-medium">Seat Direction</Label>
                <Select
                  value={periodRules.direction}
                  onValueChange={(v) => setPeriodRules({ ...periodRules, direction: v as any })}
                >
                  <SelectTrigger className="h-8 text-xs bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="snake">Snake pattern (Zigzag rows)</SelectItem>
                    <SelectItem value="front-back">Front to back (A → Z)</SelectItem>
                    <SelectItem value="back-front">Back to front (Z → A)</SelectItem>
                    <SelectItem value="random">Random pattern</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-medium">Priority Order</Label>
                <Select
                  value={periodRules.priority}
                  onValueChange={(v) => setPeriodRules({ ...periodRules, priority: v as any })}
                >
                  <SelectTrigger className="h-8 text-xs bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="class">Class-Hall Priority</SelectItem>
                    <SelectItem value="random">Random / None</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between rounded-md border bg-background p-2">
                <div>
                  <Label className="text-xs font-medium">Balance classes equally</Label>
                  <p className="text-[10px] text-muted-foreground">Even class mix per hall</p>
                </div>
                <Switch
                  checked={periodRules.balanceClassesEqually ?? true}
                  onCheckedChange={(v) => setPeriodRules({ ...periodRules, balanceClassesEqually: v })}
                />
              </div>

              <div className="flex items-center justify-between rounded-md border bg-background p-2">
                <div>
                  <Label className="text-xs font-medium">Leave alternate seats empty</Label>
                  <p className="text-[10px] text-muted-foreground">Checkerboard gaps</p>
                </div>
                <Switch
                  checked={periodRules.leaveAlternate}
                  onCheckedChange={(v) => setPeriodRules({ ...periodRules, leaveAlternate: v })}
                />
              </div>

              <div className="rounded-md border bg-background p-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-xs font-medium">Fix seat for a class</Label>
                    <p className="text-[10px] text-muted-foreground">Rotate students within slots</p>
                  </div>
                  <Switch
                    checked={!!periodRules.fixClassSeats}
                    onCheckedChange={(v) => setPeriodRules({ ...periodRules, fixClassSeats: v })}
                  />
                </div>
                {/* {periodRules.fixClassSeats && (
                  <div className="flex items-center space-x-2 pt-1 border-t">
                    <Checkbox
                      id="cFixClassSeatsMaxGap"
                      checked={periodRules.fixClassSeatsMaxGap ?? true}
                      onCheckedChange={(v) => setPeriodRules({ ...periodRules, fixClassSeatsMaxGap: !!v })}
                    />
                    <label
                      htmlFor="cFixClassSeatsMaxGap"
                      className="text-[11px] font-medium leading-none cursor-pointer text-foreground"
                    >
                      Keep class seat positions
                    </label>
                  </div>
                )} */}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsRulesModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSavePeriodRules} className="bg-emerald-600 hover:bg-emerald-700 text-white">
              Save Default Rules
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
