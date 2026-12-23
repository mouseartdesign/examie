import { useNavigate, useLocation } from "react-router-dom";
import { useState } from "react";
import { useEsas } from "@/lib/esas/store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Wand2 } from "lucide-react";
import { openUpgradePlan } from "@/components/UpgradePlanDialog";
import { toast } from "sonner";
import { generateArrangement } from "@/lib/esas/allocator";
import type { Exam, SeatingRules, SessionSlot } from "@/lib/esas/types";
import { useAuth } from "@/components/AuthProvider";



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

export default function GeneratePage() {
  const navigate = useNavigate();
  const { students, halls, exams, upsertExam, loading } = useEsas();
  const { profile } = useAuth();
  const isFree = profile?.subscriptionPlan === "Free";
  const limitReached = isFree && exams.length >= 1;
  
  if (loading) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-6">
        <Skeleton className="h-10 w-48 mb-6" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  const location = useLocation();
  const reuseExam = location.state?.reuseExam as Exam | undefined;

  const [name, setName] = useState(reuseExam?.name || "Semester Internal");
  const [date, setDate] = useState(reuseExam?.date || new Date().toISOString().slice(0, 10));
  const [classNumbers, setClassNumbers] = useState<string[]>(reuseExam?.classNumbers || []);
  const [hallIds, setHallIds] = useState<string[]>(reuseExam?.hallIds || []);
  const [rules, setRules] = useState<SeatingRules>(reuseExam?.rules || defaultRules);
  const [busy, setBusy] = useState(false);

  const uniqueClasses = Array.from(new Set(students.filter(s => s.active !== false).map(s => s.classNumber))).sort((a, b) => 
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
  );

  const toggle = (arr: string[], setter: (v: string[]) => void, id: string) =>
    setter(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);

  const totalStudents = students.filter((s) => s.active !== false && classNumbers.includes(s.classNumber)).length;
  const selectedHalls = halls.filter((h) => hallIds.includes(h.id));
  const totalRawSeats = selectedHalls.reduce((a, h) => a + h.rows * h.cols, 0);
  const totalBlockedSeats = selectedHalls.reduce((a, h) => a + (h.reserved || []).length, 0);
  const availableSeats = Math.max(0, totalRawSeats - totalBlockedSeats);
  const slack = availableSeats - totalStudents;

  const generate = () => {
    if (limitReached) {
      toast.error("Free plan limit reached (max 1 generation). Please upgrade to unlock unlimited exams.", {
        action: { label: "Buy Plan", onClick: () => openUpgradePlan() }
      });
      return;
    }
    if (classNumbers.length === 0 || hallIds.length === 0) {
      toast.error("Select at least one class and one hall");
      return;
    }
    setBusy(true);
    const exam: Exam = {
      id: `exm_${Date.now()}`,
      name, date,
      classNumbers, hallIds, rules,
      createdAt: Date.now(),
    };
    setTimeout(() => {
      const arrangement = generateArrangement(exam, students, halls, undefined, reuseExam?.arrangement?.seats);
      const saved = { ...exam, arrangement };
      upsertExam(saved);
      setBusy(false);
      toast.success(`Seating generated · ${arrangement.seats.filter(s=>s.studentId).length} seated`);
      navigate(`/preview/${saved.id}`);
    }, 250);
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Generate Seating</h1>
        <p className="text-sm text-muted-foreground">Set rules, pick halls and classes, and generate.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base">Exam details</CardTitle></CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            <div><Label>Exam name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div><Label>Date</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Capacity Summary</CardTitle></CardHeader>
          <CardContent className="space-y-1.5 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Students</span><span className="font-medium">{totalStudents}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Available Seats</span><span className="font-semibold text-foreground">{availableSeats}</span></div>
            {totalBlockedSeats > 0 && (
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Total Raw / Blocked</span>
                <span>{totalRawSeats} total ({totalBlockedSeats} blocked)</span>
              </div>
            )}
            <div className="flex justify-between pt-1 border-t">
              <span className="text-muted-foreground">Slack</span>
              <span className={slack < 0 ? "text-destructive font-medium" : "font-medium text-emerald-600"}>{slack}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-base">Classes</CardTitle>
            <Button variant="ghost" size="sm" className="h-6 text-xs px-2" onClick={() => setClassNumbers(classNumbers.length === uniqueClasses.length ? [] : uniqueClasses)}>
              {classNumbers.length === uniqueClasses.length ? "Deselect all" : "Select all"}
            </Button>
          </CardHeader>
          <CardContent className="grid gap-2">
            {uniqueClasses.map((c) => (
              <label key={c} className="flex items-center gap-2 text-sm cursor-pointer">
                <Checkbox checked={classNumbers.includes(c)} onCheckedChange={() => toggle(classNumbers, setClassNumbers, c)} />
                <span className="flex-1">{c}</span>
                <span className="text-xs text-muted-foreground">{students.filter((s) => s.classNumber === c && s.active !== false).length}</span>
              </label>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-base">Halls</CardTitle>
            <Button variant="ghost" size="sm" className="h-6 text-xs px-2" onClick={() => setHallIds(hallIds.length === halls.length ? [] : halls.map(h => h.id))}>
              {hallIds.length === halls.length ? "Deselect all" : "Select all"}
            </Button>
          </CardHeader>
          <CardContent className="grid gap-2">
            {halls.map((h) => {
              const blocked = (h.reserved || []).length;
              const usable = Math.max(0, (h.rows * h.cols) - blocked);
              return (
                <label key={h.id} className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox checked={hallIds.includes(h.id)} onCheckedChange={() => toggle(hallIds, setHallIds, h.id)} />
                  <span className="flex-1 font-medium">{h.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {usable} available {blocked > 0 ? `(${blocked} blocked)` : ""}
                  </span>
                </label>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Rules</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <div>
            <Label>Same class students</Label>
            <Select value={rules.sameClass} onValueChange={(v) => setRules({ ...rules, sameClass: v as any })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="never">Never adjacent</SelectItem>
                <SelectItem value="gap">One seat gap</SelectItem>
                <SelectItem value="any">No restriction</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Fill strategy</Label>
            <Select
              value={rules.fillStrategy === "balance-class" ? "balance" : (rules.fillStrategy || "balance")}
              onValueChange={(v) => setRules({ ...rules, fillStrategy: v as any })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="balance">Balance across halls</SelectItem>
                <SelectItem value="fill">Fill hall completely</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground mt-1">
              {rules.fillStrategy === "balance"
                ? "Distributes seats evenly across all halls"
                : "Fills 1st halls completely; remaining empty seats in last hall"}
            </p>
          </div>
          {/* <div>
            <Label>Priority</Label>
            <Select value={rules.priority} onValueChange={(v) => setRules({ ...rules, priority: v as any })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="class">Class-Hall Priority</SelectItem>
                <SelectItem value="random">Random / None</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground mt-1">
              {rules.priority === "class"
                ? "Assigns prioritized classes to designated halls first"
                : "Priority order when seating students"}
            </p>
          </div> */}
          <div className="flex items-center justify-between rounded-md border p-3">
            <div>
              <Label className="text-sm">Balance classes equally</Label>
              <p className="text-xs text-muted-foreground">Distribute each class evenly across halls</p>
            </div>
            <Switch
              checked={rules.balanceClassesEqually ?? true}
              onCheckedChange={(v) => setRules({ ...rules, balanceClassesEqually: v })}
            />
          </div>
          
          <div className="rounded-md border p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm">Fix seat for a class</Label>
                <p className="text-xs text-muted-foreground">Fixed class slots; on regenerate students rotate</p>
              </div>
              <Switch checked={!!rules.fixClassSeats} onCheckedChange={(v) => setRules({ ...rules, fixClassSeats: v })} />
            </div>
            {/* {rules.fixClassSeats && (
              <div className="hidden">
                <Checkbox
                  id="fixClassSeatsMaxGap"
                  checked={rules.fixClassSeatsMaxGap ?? true}
                  onCheckedChange={(v) => setRules({ ...rules, fixClassSeatsMaxGap: !!v })}
                />
                <label
                  htmlFor="fixClassSeatsMaxGap"
                  className="text-xs font-medium leading-none cursor-pointer select-none text-foreground"
                >
                  Keep class seat positions
                </label>
              </div>
            )} */}
          </div>
          <div className="flex items-center justify-between rounded-md border p-3">
            <div>
              <Label className="text-sm">Leave alternate seats empty</Label>
              <p className="text-xs text-muted-foreground">Checkerboard blank seats</p>
            </div>
            <Switch checked={rules.leaveAlternate} onCheckedChange={(v) => setRules({ ...rules, leaveAlternate: v })} />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button size="lg" onClick={generate} disabled={busy}>
          <Wand2 className="mr-2 h-4 w-4" />
          {busy ? "Generating…" : "Generate arrangement"}
        </Button>
      </div>
    </div>
  );
}
