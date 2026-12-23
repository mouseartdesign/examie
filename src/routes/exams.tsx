import { Link } from "react-router-dom";
import { useState, useMemo } from "react";
import { useEsas } from "@/lib/esas/store";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Trash2, Wand2, Pencil, Calendar, Clock, School, Building2, RefreshCw } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/components/AuthProvider";
import { toast } from "sonner";
import { openUpgradePlan } from "@/components/UpgradePlanDialog";
import { generateArrangement } from "@/lib/esas/allocator";
import type { Exam, SeatingRules, SessionSlot } from "@/lib/esas/types";

const DEFAULT_RULES: SeatingRules = {
  sameClass: "never",
  gender: "any",
  fillStrategy: "balance",
  balanceClassesEqually: true,
  direction: "snake",
  leaveAlternate: false,
  priority: "class",
  fixClassSeats: true,
  fixClassSeatsMaxGap: true,
};

export default function ExamsPage() {
  const { exams, setExams, upsertExam, halls, students, settings, loading } = useEsas();
  const { profile } = useAuth();
  
  const isFree = profile?.subscriptionPlan === "Free";
  const oneOffExams = useMemo(() => exams.filter((exam) => !exam.periodId), [exams]);
  const limitReached = isFree && oneOffExams.length >= 1;

  // Edit exam state
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [editName, setEditName] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editSession, setEditSession] = useState<SessionSlot>("Morning");
  const [editSemester, setEditSemester] = useState("");
  const [editClassNumbers, setEditClassNumbers] = useState<string[]>([]);
  const [editHallIds, setEditHallIds] = useState<string[]>([]);
  const [editRules, setEditRules] = useState<SeatingRules>(DEFAULT_RULES);
  const [savingEdit, setSavingEdit] = useState(false);

  // Map of hall IDs to Hall object for fast name lookups
  const hallsById = useMemo(() => new Map(halls.map((h) => [h.id, h])), [halls]);

  // Unique classes across all active students
  const uniqueClasses = useMemo(() => {
    return Array.from(new Set(students.filter((s) => s.active !== false).map((s) => s.classNumber))).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
    );
  }, [students]);

  // Sort exams by creation time descending (latest created exam on top)
  const sortedExams = useMemo(() => {
    return [...oneOffExams].sort((a, b) => {
      const timeA = a.createdAt || (a.date ? new Date(a.date).getTime() : 0);
      const timeB = b.createdAt || (b.date ? new Date(b.date).getTime() : 0);
      return timeB - timeA;
    });
  }, [oneOffExams]);

  const handleNewExamClick = (e: React.MouseEvent) => {
    if (limitReached) {
      e.preventDefault();
      toast.error("Free plan limit reached (max 1 exam). Please upgrade to create more.", {
        action: { label: "Buy Plan", onClick: () => openUpgradePlan() }
      });
    }
  };

  const handleOpenEdit = (exam: Exam) => {
    setEditingExam(exam);
    setEditName(exam.name || "");
    setEditDate(exam.date || "");
    setEditSession(exam.session || "Morning");
    setEditSemester(exam.semester || "");
    setEditClassNumbers(exam.classNumbers || []);
    setEditHallIds(exam.hallIds || []);
    setEditRules({
      ...DEFAULT_RULES,
      ...(exam.rules || {}),
    });
  };

  const toggleClass = (cls: string) => {
    setEditClassNumbers((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
    );
  };

  const toggleHall = (hallId: string) => {
    setEditHallIds((prev) =>
      prev.includes(hallId) ? prev.filter((h) => h !== hallId) : [...prev, hallId]
    );
  };

  const handleSaveEdit = (regenerate: boolean = false) => {
    if (!editingExam) return;
    if (!editName.trim()) {
      toast.error("Exam name is required");
      return;
    }
    if (editClassNumbers.length === 0 || editHallIds.length === 0) {
      toast.error("Select at least one class and one hall");
      return;
    }

    setSavingEdit(true);

    const updatedExam: Exam = {
      ...editingExam,
      name: editName.trim(),
      date: editDate,
      session: editSession,
      semester: editSemester.trim() || undefined,
      classNumbers: editClassNumbers,
      hallIds: editHallIds,
      rules: editRules,
    };

    if (regenerate) {
      const a = generateArrangement(
        updatedExam,
        students,
        halls,
        settings?.seatCodeFormat,
        editingExam.arrangement?.seats
      );
      updatedExam.arrangement = a;
      upsertExam(updatedExam);
      toast.success(`Exam updated & arrangement regenerated! (${a.seats.filter((s) => s.studentId).length} seated)`);
    } else {
      upsertExam(updatedExam);
      toast.success("Exam details updated successfully.");
    }

    setSavingEdit(false);
    setEditingExam(null);
  };

  if (loading) {
    return (
      <div className="p-6 space-y-4 max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-10 w-32" />
        </div>
        <div className="grid gap-3">
          <Skeleton className="h-32 rounded-xl" /><Skeleton className="h-32 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Exams</h1>
          <p className="text-sm text-muted-foreground">Every generated arrangement is saved here.</p>
        </div>
        <div className="flex items-center gap-2">
          {sortedExams.length > 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="text-xs text-destructive border-destructive/30 hover:bg-destructive/10 gap-1.5">
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete All One-Off Exams ({sortedExams.length})
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Delete All One-Off Exams</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to delete all {sortedExams.length} one-off exams? Students, halls, and examination-period exams will remain intact. This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={() => {
                      setExams(exams.filter((exam) => exam.periodId));
                      toast.success("All one-off exams deleted successfully.");
                    }}
                  >
                    Delete All
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          <Button asChild onClick={handleNewExamClick}><Link to="/generate"><Wand2 className="mr-2 h-4 w-4" /> New Exam</Link></Button>
        </div>
      </div>

      {sortedExams.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground text-sm">No exams yet. Generate one to get started.</CardContent></Card>
      ) : (
        <div className="grid gap-3">
          {sortedExams.map((e) => {
            const sortedClasses = [...(e.classNumbers || [])].sort((a, b) =>
              String(a).localeCompare(String(b), undefined, { numeric: true })
            );
            const hallNames = (e.hallIds || [])
              .map((id) => hallsById.get(id)?.name || id)
              .sort((a, b) => a.localeCompare(b));

            return (
              <Card key={e.id} className="hover:border-border/80 transition-colors">
                <CardContent className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-base">{e.name}</span>
                      {e.rules?.fixClassSeats && (
                        <Badge variant="outline" className="text-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30">
                          Fixed Class Pattern
                        </Badge>
                      )}
                    </div>
                    
                    <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                      {e.date && (
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {e.date}
                        </span>
                      )}
                      {e.session && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {e.session}
                        </span>
                      )}
                      {e.semester && (
                        <span className="flex items-center gap-1">
                          Semester {e.semester}
                        </span>
                      )}
                    </div>

                    {/* Classes and Halls breakdown */}
                    <div className="space-y-1.5 pt-1 text-xs">
                      <div className="flex items-start gap-1.5 flex-wrap">
                        <span className="text-muted-foreground flex items-center gap-1 font-medium shrink-0">
                          <School className="h-3.5 w-3.5" /> Classes ({sortedClasses.length}):
                        </span>
                        <div className="flex gap-1 flex-wrap">
                          {sortedClasses.map((cls) => (
                            <span
                              key={cls}
                              className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-medium bg-secondary text-secondary-foreground border border-border"
                            >
                              CL {cls}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-start gap-1.5 flex-wrap">
                        <span className="text-muted-foreground flex items-center gap-1 font-medium shrink-0">
                          <Building2 className="h-3.5 w-3.5" /> Halls ({hallNames.length}):
                        </span>
                        <div className="flex gap-1 flex-wrap">
                          {hallNames.map((hName, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-medium bg-muted text-muted-foreground border border-border"
                            >
                              {hName}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="pt-1 flex gap-1.5 flex-wrap">
                      {e.arrangement && (
                        <Badge variant="default" className="bg-emerald-600 hover:bg-emerald-700">
                          {e.arrangement.seats.filter((s) => s.studentId).length} seated
                        </Badge>
                      )}
                      {e.arrangement && e.arrangement.unallocated.length > 0 && (
                        <Badge variant="destructive">
                          {e.arrangement.unallocated.length} unallocated
                        </Badge>
                      )}
                      {e.rules?.sameClass && (
                        <Badge variant="secondary">
                          {e.rules.sameClass === "never" ? "Never adjacent" : e.rules.sameClass === "gap" ? "1-seat gap" : e.rules.sameClass === "sameRow" ? "Same row" : "No same-class rule"}
                        </Badge>
                      )}
                      <Badge variant="outline" className="text-muted-foreground">
                        {e.rules?.fillStrategy === "fill" ? "Fill hall completely" : "Balanced across halls"}
                      </Badge>
                      <Badge variant="outline" className={e.rules?.balanceClassesEqually === false ? "border-amber-500/40 text-amber-600 dark:text-amber-400" : "text-muted-foreground"}>
                        {e.rules?.balanceClassesEqually === false ? "Classes not balanced" : "Classes balanced"}
                      </Badge>
                      {e.rules?.fixClassSeats && (
                        <Badge variant="secondary" className="bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20">
                          Fixed Pattern
                        </Badge>
                      )}
                      {e.rules?.leaveAlternate && (
                        <Badge variant="secondary" className="bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20">
                          Checkerboard
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1 text-xs"
                      onClick={() => handleOpenEdit(e)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>

                    {e.arrangement && (
                      <Button asChild size="sm">
                        <Link to={`/preview/${e.id}`}>Open</Link>
                      </Button>
                    )}

                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 h-8 w-8"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete Exam</AlertDialogTitle>
                          <AlertDialogDescription>
                            Are you sure you want to delete <span className="font-semibold text-foreground">"{e.name}"</span>? This will permanently remove the seating arrangement record.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            onClick={() => {
                              setExams(exams.filter((x) => x.id !== e.id));
                              toast.success(`Exam "${e.name}" deleted successfully.`);
                            }}
                          >
                            Delete Exam
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Edit Exam Dialog */}
      <Dialog open={!!editingExam} onOpenChange={(open) => { if (!open) setEditingExam(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg flex items-center gap-2">
              <Pencil className="h-4 w-4" /> Edit Exam Details
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Exam Name</Label>
                <Input value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="e.g. Semester Exam" />
              </div>
              <div className="space-y-1.5">
                <Label>Date</Label>
                <Input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Session</Label>
                <Select value={editSession} onValueChange={(v: SessionSlot) => setEditSession(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Morning">Morning</SelectItem>
                    <SelectItem value="Afternoon">Afternoon</SelectItem>
                    <SelectItem value="Evening">Evening</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Semester (Optional)</Label>
                <Input value={editSemester} onChange={(e) => setEditSemester(e.target.value)} placeholder="e.g. 4" />
              </div>
            </div>

            {/* Classes selection */}
            <div className="space-y-2 border rounded-md p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold uppercase text-muted-foreground tracking-wider">
                  Classes ({editClassNumbers.length} selected)
                </Label>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 text-xs px-2"
                  onClick={() => setEditClassNumbers(editClassNumbers.length === uniqueClasses.length ? [] : uniqueClasses)}
                >
                  {editClassNumbers.length === uniqueClasses.length ? "Deselect all" : "Select all"}
                </Button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-36 overflow-y-auto p-1">
                {uniqueClasses.map((c) => (
                  <label key={c} className="flex items-center gap-2 text-xs cursor-pointer hover:bg-accent/50 p-1.5 rounded">
                    <Checkbox
                      checked={editClassNumbers.includes(c)}
                      onCheckedChange={() => toggleClass(c)}
                    />
                    <span className="font-medium flex-1">CL {c}</span>
                    <span className="text-muted-foreground text-[11px]">
                      {students.filter((s) => s.classNumber === c && s.active !== false).length}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Halls selection */}
            <div className="space-y-2 border rounded-md p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold uppercase text-muted-foreground tracking-wider">
                  Halls ({editHallIds.length} selected)
                </Label>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 text-xs px-2"
                  onClick={() => setEditHallIds(editHallIds.length === halls.length ? [] : halls.map((h) => h.id))}
                >
                  {editHallIds.length === halls.length ? "Deselect all" : "Select all"}
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto p-1">
                {halls.map((h) => {
                  const blocked = (h.reserved || []).length;
                  const usable = Math.max(0, h.rows * h.cols - blocked);
                  return (
                    <label key={h.id} className="flex items-center gap-2 text-xs cursor-pointer hover:bg-accent/50 p-1.5 rounded">
                      <Checkbox
                        checked={editHallIds.includes(h.id)}
                        onCheckedChange={() => toggleHall(h.id)}
                      />
                      <span className="font-medium flex-1 truncate">{h.name}</span>
                      <span className="text-muted-foreground text-[11px] shrink-0">
                        {usable} seats
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Rules */}
            <div className="space-y-3 border rounded-md p-3">
              <Label className="text-xs font-semibold uppercase text-muted-foreground tracking-wider">
                Seating Rules
              </Label>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Same class students</Label>
                  <Select
                    value={editRules.sameClass}
                    onValueChange={(v: any) => setEditRules({ ...editRules, sameClass: v })}
                  >
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="never">Never adjacent</SelectItem>
                      <SelectItem value="gap">One seat gap</SelectItem>
                      {editRules.sameClass === "sameRow" && <SelectItem value="sameRow" disabled>Same row (previously selected)</SelectItem>}
                      <SelectItem value="any">No restriction</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Fill strategy</Label>
                  <Select
                    value={editRules.fillStrategy === "balance-class" ? "balance" : (editRules.fillStrategy || "balance")}
                    onValueChange={(v: any) => setEditRules({ ...editRules, fillStrategy: v })}
                  >
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="balance">Balance across halls</SelectItem>
                      <SelectItem value="fill">Fill hall completely</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">
                    {editRules.fillStrategy === "balance"
                      ? "Distributes seats evenly across all halls"
                      : "Fills 1st halls completely; remaining empty seats in last hall"}
                  </p>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Seat direction</Label>
                  <Select
                    value={editRules.direction}
                    onValueChange={(v: any) => setEditRules({ ...editRules, direction: v })}
                  >
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="front-back">Front to back (Row A → Z)</SelectItem>
                      <SelectItem value="back-front">Back to front (Row Z → A)</SelectItem>
                      <SelectItem value="snake">Snake pattern (Zigzag rows)</SelectItem>
                      <SelectItem value="random">Random pattern</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">
                    Order seats are filled inside each hall
                  </p>
                </div>

                {/* <div className="space-y-1">
                  <Label className="text-xs">Priority</Label>
                  <Select
                    value={editRules.priority}
                    onValueChange={(v: any) => setEditRules({ ...editRules, priority: v })}
                  >
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="class">Class-Hall Priority</SelectItem>
                      <SelectItem value="random">Random / None</SelectItem>
                      <SelectItem value="girls">Girls first</SelectItem>
                      <SelectItem value="boys">Boys first</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">
                    {editRules.priority === "class"
                      ? "Assigns prioritized classes to designated halls first"
                      : "Priority order when seating students"}
                  </p>
                </div> */}
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <div className="flex items-center justify-between rounded border p-2.5 text-xs">
                  <div>
                    <span className="font-medium">Balance classes equally</span>
                    <p className="text-[11px] text-muted-foreground">Distribute each class evenly across halls</p>
                  </div>
                  <Switch
                    checked={editRules.balanceClassesEqually ?? true}
                    onCheckedChange={(v) => setEditRules({ ...editRules, balanceClassesEqually: v })}
                  />
                </div>

                <div className="flex items-center justify-between rounded border p-2.5 text-xs">
                  <div>
                    <span className="font-medium">Leave alternate seats empty</span>
                    <p className="text-[11px] text-muted-foreground">Checkerboard blank seats</p>
                  </div>
                  <Switch
                    checked={!!editRules.leaveAlternate}
                    onCheckedChange={(v) => setEditRules({ ...editRules, leaveAlternate: v })}
                  />
                </div>

                <div className="rounded border p-2.5 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-medium">Fix seat for a class</span>
                      <p className="text-[11px] text-muted-foreground">Fixed class slots; on regenerate students rotate</p>
                    </div>
                    <Switch
                      checked={!!editRules.fixClassSeats}
                      onCheckedChange={(v) => setEditRules({ ...editRules, fixClassSeats: v })}
                    />
                  </div>
                  {/* {editRules.fixClassSeats && (
                    <div className="hidden">
                      <Checkbox
                        id="editFixClassSeatsMaxGap"
                        checked={editRules.fixClassSeatsMaxGap ?? true}
                        onCheckedChange={(v) => setEditRules({ ...editRules, fixClassSeatsMaxGap: !!v })}
                      />
                      <label
                        htmlFor="editFixClassSeatsMaxGap"
                        className="text-[11px] font-medium leading-none cursor-pointer select-none text-foreground"
                      >
                        Keep class seat positions
                      </label>
                    </div>
                  )} */}
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setEditingExam(null)}>
              Cancel
            </Button>
            <Button
              variant="secondary"
              disabled={savingEdit}
              onClick={() => handleSaveEdit(false)}
            >
              Save Details Only
            </Button>
            <Button
              disabled={savingEdit}
              onClick={() => handleSaveEdit(true)}
              className="gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Save & Regenerate Seating
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
