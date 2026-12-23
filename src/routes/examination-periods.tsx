import { useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useEsas } from "@/lib/esas/store";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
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
  Plus,
  ArrowRight,
  Pencil,
  Trash2,
  CheckCircle2,
  Clock,
  Sparkles,
  School,
  Building2,
  FileSpreadsheet,
  AlertCircle,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import type { ExaminationPeriod, SeatingRules, TimetableEntry } from "@/lib/esas/types";
import { useAuth } from "@/components/AuthProvider";
import { openUpgradePlan } from "@/components/UpgradePlanDialog";
import { parseTimetableCSV } from "@/lib/esas/timetable-import";
import dhTimetableCsv from "@/data/dh-timetable.csv?raw";

const defaultRules: SeatingRules = {
  sameClass: "never",
  gender: "any",
  fillStrategy: "balance",
  balanceClassesEqually: true,
  direction: "snake",
  leaveAlternate: false,
  priority: "random",
  fixClassSeats: true,
  fixClassSeatsMaxGap: true,
};

export default function ExaminationPeriodsPage() {
  const navigate = useNavigate();
  const {
    examinationPeriods,
    upsertExaminationPeriod,
    deleteExaminationPeriod,
    students,
    halls,
    exams,
    loading,
  } = useEsas();
  const { profile } = useAuth();
  const isFree = profile?.subscriptionPlan === "Free";

  // Dialog states
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingPeriod, setEditingPeriod] = useState<ExaminationPeriod | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Form states
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [selectedHallPool, setSelectedHallPool] = useState<string[]>([]);
  const [rules, setRules] = useState<SeatingRules>(defaultRules);
  const [presetTimetable, setPresetTimetable] = useState<TimetableEntry[] | null>(null);
  const [isDhPreset, setIsDhPreset] = useState(false);
  const [includeNiics, setIncludeNiics] = useState(false);

  // Unique classes across active students
  const uniqueClasses = useMemo(() => {
    return Array.from(
      new Set(students.filter((s) => s.active !== false).map((s) => s.classNumber))
    ).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
  }, [students]);

  const selectableClasses = useMemo(
    () => Array.from(new Set([...uniqueClasses, ...selectedClasses])).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
    ),
    [uniqueClasses, selectedClasses]
  );

  const openCreateModal = () => {
    if (isFree && examinationPeriods.length >= 1) {
      toast.error("Free plan limit reached (max 1 examination period). Please upgrade to create more.", {
        action: { label: "Buy Plan", onClick: () => openUpgradePlan() },
      });
      return;
    }
    setName(`Annual Examination ${new Date().getFullYear()}`);
    setStartDate(new Date().toISOString().slice(0, 10));
    setEndDate(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
    // Default to selecting all classes and all halls
    setSelectedClasses([...uniqueClasses]);
    setSelectedHallPool(halls.map((h) => h.id));
    setRules({ ...defaultRules });
    setPresetTimetable(null);
    setIsDhPreset(false);
    setEditingPeriod(null);
    setIsCreateOpen(true);
  };

  const openDhConfigModal = () => {
    if (isFree && examinationPeriods.length >= 1) {
      toast.error("Free plan limit reached (max 1 examination period). Please upgrade to create more.", {
        action: { label: "Buy Plan", onClick: () => openUpgradePlan() },
      });
      return;
    }

    const { entries, errors } = parseTimetableCSV(dhTimetableCsv);
    if (entries.length === 0) {
      toast.error("The Darul Huda timetable preset could not be loaded.");
      return;
    }
    if (isFree && entries.length > 3) {
      toast.error("The Darul Huda preset contains more than 3 exam sessions and requires a Premium plan.", {
        action: { label: "Buy Plan", onClick: () => openUpgradePlan() },
      });
      return;
    }

    const dates = entries.map((entry) => entry.date).sort();
    const year = dates[0]?.slice(0, 4) || new Date().getFullYear();

    setIncludeNiics(false);
    setName(`Darul Huda Examination ${year}`);
    setStartDate(dates[0]);
    setEndDate(dates[dates.length - 1]);
    setSelectedClasses([...uniqueClasses]);
    setSelectedHallPool(halls.map((hall) => hall.id));
    setRules({ ...defaultRules });
    setPresetTimetable(entries);
    setIsDhPreset(true);
    setEditingPeriod(null);
    setIsCreateOpen(true);

    if (errors.length > 0) {
      toast.warning(`Darul Huda preset loaded with ${errors.length} row warning${errors.length === 1 ? "" : "s"}.`);
    }
  };

  const openEditModal = (period: ExaminationPeriod) => {
    setEditingPeriod(period);
    setName(period.name);
    setStartDate(period.startDate);
    setEndDate(period.endDate);
    setSelectedClasses(period.classNumbers || []);
    setSelectedHallPool(period.hallPool || []);
    setRules({ ...defaultRules, ...(period.defaultRules || {}) });
    setPresetTimetable(null);
    setIsDhPreset(false);
    setIsCreateOpen(true);
  };

  const handleSavePeriod = () => {
    if (!name.trim()) {
      toast.error("Please provide a name for this examination period");
      return;
    }
    if (selectedClasses.length === 0) {
      toast.error("Please select at least one participating class");
      return;
    }
    if (selectedHallPool.length === 0) {
      toast.error("Please select at least one exam hall for the pool");
      return;
    }

    if (!editingPeriod && isFree && examinationPeriods.length >= 1) {
      toast.error("Free plan limit reached (max 1 examination period). Please upgrade to create more.", {
        action: { label: "Buy Plan", onClick: () => openUpgradePlan() },
      });
      return;
    }

    const id = editingPeriod?.id || `period_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newPeriod: ExaminationPeriod = {
      id,
      name: name.trim(),
      startDate,
      endDate,
      classNumbers: selectedClasses,
      hallPool: selectedHallPool,
      defaultRules: rules,
      timetable: editingPeriod?.timetable || (isDhPreset
        ? parseTimetableCSV(includeNiics ? dhTimetableCsv : dhTimetableCsv.split(/\r?\n/).filter((line) => !/\(\s*NIICS\s*\)/i.test(line)).join("\n"), selectedClasses).entries
        : presetTimetable) || [],
      createdAt: editingPeriod?.createdAt || Date.now(),
      updatedAt: Date.now(),
    };

    upsertExaminationPeriod(newPeriod);
    setIsCreateOpen(false);
    toast.success(editingPeriod ? "Examination Period updated" : "Examination Period created!");

    if (!editingPeriod) {
      navigate(`/examination/${id}`);
    }
  };

  const handleDeletePeriod = () => {
    if (!deletingId) return;
    deleteExaminationPeriod(deletingId);
    setDeletingId(null);
    toast.success("Examination Period deleted");
  };

  const toggleClass = (cls: string) => {
    setSelectedClasses((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
    );
  };

  const toggleHall = (hallId: string) => {
    setSelectedHallPool((prev) =>
      prev.includes(hallId) ? prev.filter((h) => h !== hallId) : [...prev, hallId]
    );
  };

  if (loading) {
    return (
      <div className="p-6 max-w-6xl mx-auto space-y-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Free Plan Usage Banner */}
      {isFree && (
        <div className="flex items-center justify-between p-3 rounded-lg border bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <span>
              Free plan limit: <strong>{examinationPeriods.length}/1</strong> examination period (up to 3 exam sessions). Upgrade to Premium for unlimited examination periods and sessions.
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

      {/* Top Banner & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">Examination Periods</h1>
            {/* <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 border-emerald-200">
              V2 System
            </Badge> */}
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Plan complete 2–3 week exam seasons with multi-session timetables and bulk 1-click seating.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <Button onClick={openDhConfigModal} variant="outline" size="lg" className="border-emerald-600/40 text-emerald-800 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/30 shadow-sm">
            <School className="mr-2 h-4 w-4" /> Configure DH Exam
          </Button>
          <Button onClick={openCreateModal} size="lg" className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm">
            <Plus className="mr-2 h-4 w-4" /> New Examination Period
          </Button>
        </div>
      </div>

      {/* Workflow Explainer Card */}
      {/* <Card className="bg-gradient-to-r from-emerald-500/10 via-primary/5 to-accent/20 border-emerald-500/20">
        <CardContent className="p-4 sm:p-6">
          <div className="flex items-start gap-4">
            <div className="h-10 w-10 shrink-0 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-md">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-foreground">How V2 Saves You Time</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Instead of configuring seats room by room for every single exam, enter your timetable once.
                Examie will automatically select rooms, maximize student separation between classes, and assign invigilators with zero manual fatigue.
              </p>
            </div>
          </div>
        </CardContent>
      </Card> */}

      {/* Period List */}
      {examinationPeriods.length === 0 ? (
        <Card className="border-dashed border-2 p-12 text-center">
          <div className="flex flex-col items-center justify-center space-y-4 max-w-md mx-auto">
            <div className="h-14 w-14 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600">
              <CalendarDays className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold">No Examination Periods Yet</h3>
              <p className="text-xs text-muted-foreground">
                Get started by creating your first Examination Period (e.g. 2026 Annual Exams, First Term, Semester Finals).
              </p>
            </div>
            <Button onClick={openCreateModal} className="bg-emerald-600 hover:bg-emerald-700 text-white">
              <Plus className="mr-2 h-4 w-4" /> Create Examination Period
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {examinationPeriods.map((period) => {
            const totalSessions = period.timetable?.length || 0;
            const generatedSessions = period.timetable?.filter((t) => t.status === "generated").length || 0;
            const pendingSessions = totalSessions - generatedSessions;
            const isAllGenerated = totalSessions > 0 && generatedSessions === totalSessions;

            // Count participating students
            const participatingStudentsCount = students.filter(
              (s) => s.active !== false && period.classNumbers.includes(s.classNumber)
            ).length;

            return (
              <Card key={period.id} className="hover:shadow-md transition-all border-border/80 flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-lg font-bold">{period.name}</CardTitle>
                      <CardDescription className="text-xs flex items-center gap-1.5 mt-1">
                        <CalendarDays className="h-3.5 w-3.5 text-emerald-600" />
                        {period.startDate} to {period.endDate}
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-foreground"
                        onClick={() => openEditModal(period)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                        onClick={() => setDeletingId(period.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 flex-1">
                  {/* Stats Grid */}
                  <div className="grid grid-cols-3 gap-2 p-3 bg-muted/40 rounded-lg text-center">
                    <div>
                      <div className="text-xs text-muted-foreground">Sessions</div>
                      <div className="text-base font-semibold mt-0.5">{totalSessions}</div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">Classes</div>
                      <div className="text-base font-semibold mt-0.5">{period.classNumbers.length}</div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">Students</div>
                      <div className="text-base font-semibold mt-0.5">{participatingStudentsCount}</div>
                    </div>
                  </div>

                  {/* Status Progress */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>Seating Generation</span>
                      <span className="font-medium text-foreground">
                        {generatedSessions} / {totalSessions} sessions
                      </span>
                    </div>
                    <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          isAllGenerated ? "bg-emerald-600" : "bg-primary"
                        }`}
                        style={{
                          width: `${totalSessions > 0 ? (generatedSessions / totalSessions) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Hall Pool Badges */}
                  <div className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">Halls ({period.hallPool.length}): </span>
                    {period.hallPool
                      .map((hid) => halls.find((h) => h.id === hid)?.name || hid)
                      .slice(0, 4)
                      .join(", ")}
                    {period.hallPool.length > 4 && ` +${period.hallPool.length - 4} more`}
                  </div>
                </CardContent>

                <div className="p-4 pt-0 border-t mt-4 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs">
                    {isAllGenerated ? (
                      <Badge className="bg-emerald-100 text-emerald-800 border-0 flex items-center gap-1 hover:bg-emerald-100">
                        <CheckCircle2 className="h-3 w-3" /> All Generated
                      </Badge>
                    ) : totalSessions === 0 ? (
                      <Badge variant="outline" className="text-muted-foreground">
                        Timetable Empty
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-amber-700 bg-amber-50">
                        {pendingSessions} Pending
                      </Badge>
                    )}
                  </div>
                  <Button asChild size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white">
                    <Link to={`/examination/${period.id}`}>
                      Open Control Center <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingPeriod ? "Edit Examination Period" : isDhPreset ? "Configure Darul Huda Examination" : "Create Examination Period"}
            </DialogTitle>
            <DialogDescription>
              {isDhPreset
                ? `The supplied Darul Huda timetable is ready with ${presetTimetable?.length || 0} sessions. Review the defaults and create the period.`
                : "Set up the exam season, participating classes, candidate hall pool, and default seating rules."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Period Name */}
            <div className="space-y-1.5">
              <Label htmlFor="periodName">Period Name</Label>
              <Input
                id="periodName"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. 2026 Annual Examination"
              />
            </div>

            {/* Date Range */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="startDate">Start Date</Label>
                <Input
                  id="startDate"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="endDate">End Date</Label>
                <Input
                  id="endDate"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>

            {/* Class Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium">Participating Classes</Label>
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    className="text-primary hover:underline"
                    onClick={() => setSelectedClasses([...uniqueClasses])}
                  >
                    Select All
                  </button>
                  <span className="text-muted-foreground">•</span>
                  <button
                    type="button"
                    className="text-muted-foreground hover:underline"
                    onClick={() => setSelectedClasses([])}
                  >
                    Clear
                  </button>
                </div>
              </div>
              {selectableClasses.length === 0 ? (
                <p className="text-xs text-amber-600 bg-amber-50 p-2.5 rounded-md border border-amber-200">
                  No active students found. Add students in the Students tab first.
                </p>
              ) : (
                <div className="grid grid-cols-4 gap-2 max-h-36 overflow-y-auto p-2 border rounded-md bg-muted/20">
                  {selectableClasses.map((cls) => {
                    const isChecked = selectedClasses.includes(cls);
                    return (
                      <label
                        key={cls}
                        className={`flex items-center gap-2 p-1.5 rounded cursor-pointer text-xs border transition-colors ${
                          isChecked
                            ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-medium"
                            : "border-transparent hover:bg-muted"
                        }`}
                      >
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={() => toggleClass(cls)}
                        />
                        <span>Class {cls}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Hall Pool Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium">Hall Pool</Label>
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    className="text-primary hover:underline"
                    onClick={() => setSelectedHallPool(halls.map((h) => h.id))}
                  >
                    Select All
                  </button>
                  <span className="text-muted-foreground">•</span>
                  <button
                    type="button"
                    className="text-muted-foreground hover:underline"
                    onClick={() => setSelectedHallPool([])}
                  >
                    Clear
                  </button>
                </div>
              </div>
              {halls.length === 0 ? (
                <p className="text-xs text-amber-600 bg-amber-50 p-2.5 rounded-md border border-amber-200">
                  No halls found. Create exam halls in the Exam Halls tab first.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto p-2 border rounded-md bg-muted/20">
                  {halls.map((hall) => {
                    const isChecked = selectedHallPool.includes(hall.id);
                    const cap = hall.rows * hall.cols;
                    return (
                      <label
                        key={hall.id}
                        className={`flex items-center gap-2 p-2 rounded cursor-pointer text-xs border transition-colors ${
                          isChecked
                            ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-medium"
                            : "border-transparent hover:bg-muted"
                        }`}
                      >
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={() => toggleHall(hall.id)}
                        />
                        <div className="truncate">
                          <div>{hall.name || hall.hallNumber || "Hall"}</div>
                          <div className="text-[10px] text-muted-foreground">{cap} seats</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Default Seating Rules Section */}
            <div className="space-y-3 pt-3 border-t">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <SlidersHorizontal className="h-4 w-4 text-emerald-600" />
                    Default Seating Rules
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    These rules apply automatically when generating seating for every exam session in this period.
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 p-3 bg-muted/20 border rounded-lg">
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Same Class Students</Label>
                  <Select
                    value={rules.sameClass}
                    onValueChange={(v) => setRules({ ...rules, sameClass: v as any })}
                  >
                    <SelectTrigger className="h-8 text-xs bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="never">Never adjacent (Bench aware)</SelectItem>
                      <SelectItem value="gap">One seat gap</SelectItem>
                      {rules.sameClass === "sameRow" && <SelectItem value="sameRow" disabled>Same row (previously selected)</SelectItem>}
                      <SelectItem value="any">No restriction</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-medium">Fill Strategy</Label>
                  <Select
                    value={rules.fillStrategy === "balance-class" ? "balance" : (rules.fillStrategy || "balance")}
                    onValueChange={(v) => setRules({ ...rules, fillStrategy: v as any })}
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

                <div className="flex items-center justify-between rounded-md border bg-background p-2">
                  <div>
                    <Label className="text-xs font-medium">Balance classes equally</Label>
                    <p className="text-[10px] text-muted-foreground">Even class mix per hall</p>
                  </div>
                  <Switch
                    checked={rules.balanceClassesEqually ?? true}
                    onCheckedChange={(v) => setRules({ ...rules, balanceClassesEqually: v })}
                  />
                </div>

                <div className="flex items-center justify-between rounded-md border bg-background p-2">
                  <div>
                    <Label className="text-xs font-medium">Leave alternate seats empty</Label>
                    <p className="text-[10px] text-muted-foreground">Checkerboard gaps</p>
                  </div>
                  <Switch
                    checked={rules.leaveAlternate}
                    onCheckedChange={(v) => setRules({ ...rules, leaveAlternate: v })}
                  />
                </div>

                <div className="rounded-md border bg-background p-2 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label className="text-xs font-medium">Fix seat for a class</Label>
                      <p className="text-[10px] text-muted-foreground">Rotate students within slots</p>
                    </div>
                    <Switch
                      checked={!!rules.fixClassSeats}
                      onCheckedChange={(v) => setRules({ ...rules, fixClassSeats: v })}
                    />
                  </div>
                  {/* {rules.fixClassSeats && (
                    <div className="flex items-center space-x-2 pt-1 border-t">
                      <Checkbox
                        id="pFixClassSeatsMaxGap"
                        checked={rules.fixClassSeatsMaxGap ?? true}
                        onCheckedChange={(v) => setRules({ ...rules, fixClassSeatsMaxGap: !!v })}
                      />
                      <label
                        htmlFor="pFixClassSeatsMaxGap"
                        className="text-[11px] font-medium leading-none cursor-pointer text-foreground"
                      >
                        Keep class seat positions
                      </label>
                    </div>
                  )} */}
                </div>
              </div>
            </div>
            {isDhPreset && (
              <div className="flex items-center gap-2">
                <Checkbox id="include-niics" className="h-4 w-4" checked={includeNiics} onCheckedChange={(checked) => setIncludeNiics(checked === true)} />
                <Label htmlFor="include-niics" className="cursor-pointer text-xs font-medium">Include NIICS subjects</Label>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSavePeriod} className="bg-emerald-600 hover:bg-emerald-700 text-white">
              {editingPeriod ? "Save Changes" : isDhPreset ? "Create DH Exam & Open Timetable" : "Create & Open Timetable"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deletingId} onOpenChange={() => setDeletingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Examination Period?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove this Examination Period and its timetable entries.
              Generated exam arrangements will remain preserved in your history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeletePeriod} className="bg-red-600 hover:bg-red-700 text-white">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
