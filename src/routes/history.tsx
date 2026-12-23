import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useEsas } from "@/lib/esas/store";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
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
import { MoreVertical, Copy, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Exam } from "@/lib/esas/types";
import { useAuth } from "@/components/AuthProvider";
import { openUpgradePlan } from "@/components/UpgradePlanDialog";

export default function HistoryPage() {
  const { exams, setExams, upsertExam } = useEsas();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const sorted = [...exams].sort((a, b) => b.createdAt - a.createdAt);
  
  const [deleteTargetExam, setDeleteTargetExam] = useState<Exam | null>(null);

  const handleDuplicate = (e: Exam) => {
    if (profile?.subscriptionPlan === "Free" && exams.length >= 1) {
      toast.error("Free plan limit reached (max 1 exam). Please upgrade to duplicate.", {
        action: { label: "Buy Plan", onClick: () => openUpgradePlan() }
      });
      return;
    }

    const newExam: Exam = {
      ...e,
      id: `exm_${Date.now()}`,
      name: `${e.name} (Copy)`,
      createdAt: Date.now(),
    };
    upsertExam(newExam);
    toast.success("Exam duplicated");
  };

  const handleReuse = (e: Exam) => {
    navigate("/generate", { state: { reuseExam: e } });
  };

  const confirmDelete = () => {
    if (!deleteTargetExam) return;
    const id = deleteTargetExam.id;
    const name = deleteTargetExam.name;
    setExams(exams.filter((x) => x.id !== id));
    setDeleteTargetExam(null);
    toast.success(`Exam "${name}" deleted from history.`);
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-semibold">History</h1>
          <p className="text-sm text-muted-foreground">Every generated arrangement is saved permanently.</p>
        </div>
      </div>

      {sorted.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground text-sm">No history yet.</CardContent></Card>
      ) : (
        <div className="grid gap-3">
          {sorted.map((e) => (
            <Card key={e.id}>
              <CardContent className="py-4 flex items-center gap-4 flex-wrap">
                <div className="flex-1 min-w-[200px]">
                  <div className="font-medium">{e.name}</div>
                  <div className="text-xs text-muted-foreground">Generated {new Date(e.createdAt).toLocaleString()}</div>
                  <div className="mt-2 flex gap-1 flex-wrap">
                    {e.arrangement && <Badge>{e.arrangement.seats.filter((s) => s.studentId).length} seated</Badge>}
                    <Badge variant="secondary">{e.date} · {e.session || "Session"}</Badge>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {e.arrangement && <Button asChild variant="outline" size="sm"><Link to={`/preview/${e.id}`}>Open</Link></Button>}
                  
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="icon" variant="ghost"><MoreVertical className="h-4 w-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => handleDuplicate(e)} className="cursor-pointer">
                        <Copy className="h-4 w-4 mr-2" /> Duplicate
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleReuse(e)} className="cursor-pointer">
                        <RotateCcw className="h-4 w-4 mr-2" /> Reuse Settings
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setDeleteTargetExam(e)} className="cursor-pointer text-destructive focus:text-destructive">
                        <Trash2 className="h-4 w-4 mr-2" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Delete Exam Confirmation Dialog */}
      <AlertDialog open={!!deleteTargetExam} onOpenChange={(open) => !open && setDeleteTargetExam(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete History Record</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <span className="font-semibold text-foreground">"{deleteTargetExam?.name}"</span> from history? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeleteTargetExam(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={confirmDelete}
            >
              Delete Record
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}
