import { useMemo } from "react";
import { useEsas } from "@/lib/esas/store";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ArrowRight } from "lucide-react";

export default function CompareDialog({ exam1Id, exam2Id, onClose }: { exam1Id: string; exam2Id: string; onClose: () => void }) {
  const { exams, students, halls } = useEsas();

  const exam1 = exams.find(e => e.id === exam1Id);
  const exam2 = exams.find(e => e.id === exam2Id);

  const studentsById = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const hallsById = useMemo(() => new Map(halls.map((h) => [h.id, h])), [halls]);

  const comparison = useMemo(() => {
    if (!exam1 || !exam2 || !exam1.arrangement || !exam2.arrangement) return null;

    const map1 = new Map(exam1.arrangement.seats.filter(s => s.studentId).map(s => [s.studentId, s]));
    const map2 = new Map(exam2.arrangement.seats.filter(s => s.studentId).map(s => [s.studentId, s]));

    const allStudentIds = new Set([...map1.keys(), ...map2.keys()]);

    const changes: { studentId: string; studentName: string; from: string; to: string }[] = [];
    
    let moved = 0;
    let newlySeated = 0;
    let unseated = 0;

    allStudentIds.forEach(studentId => {
      if (!studentId) return;
      const s1 = map1.get(studentId);
      const s2 = map2.get(studentId);
      const student = studentsById.get(studentId);
      if (!student) return;

      const loc1 = s1 ? `${hallsById.get(s1.hallId)?.name || 'Unknown'} - ${s1.seatLabel}` : 'Unseated';
      const loc2 = s2 ? `${hallsById.get(s2.hallId)?.name || 'Unknown'} - ${s2.seatLabel}` : 'Unseated';

      if (loc1 !== loc2) {
        changes.push({
          studentId,
          studentName: student.name,
          from: loc1,
          to: loc2
        });
        
        if (!s1 && s2) newlySeated++;
        else if (s1 && !s2) unseated++;
        else moved++;
      }
    });

    return {
      seated1: map1.size,
      seated2: map2.size,
      unallocated1: exam1.arrangement.unallocated.length,
      unallocated2: exam2.arrangement.unallocated.length,
      moved,
      newlySeated,
      unseated,
      changes: changes.sort((a, b) => a.studentName.localeCompare(b.studentName))
    };
  }, [exam1, exam2, studentsById, hallsById]);

  if (!exam1 || !exam2) return null;

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Compare Versions</DialogTitle>
        </DialogHeader>

        {comparison ? (
          <div className="space-y-6 overflow-hidden flex flex-col">
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 border rounded-xl bg-slate-50">
                <div className="font-semibold text-lg truncate" title={exam1.name}>{exam1.name}</div>
                <div className="text-xs text-muted-foreground">{new Date(exam1.createdAt).toLocaleString()}</div>
                <div className="mt-3 space-y-1 text-sm">
                  <div className="flex justify-between"><span>Seated:</span> <span className="font-medium">{comparison.seated1}</span></div>
                  <div className="flex justify-between"><span>Unallocated:</span> <span className="font-medium text-destructive">{comparison.unallocated1}</span></div>
                </div>
              </div>
              <div className="p-4 border rounded-xl bg-slate-50 relative">
                <div className="absolute -left-3 top-1/2 -translate-y-1/2 bg-white rounded-full p-1 shadow-sm border text-muted-foreground z-10">
                  <ArrowRight className="h-4 w-4" />
                </div>
                <div className="font-semibold text-lg truncate" title={exam2.name}>{exam2.name}</div>
                <div className="text-xs text-muted-foreground">{new Date(exam2.createdAt).toLocaleString()}</div>
                <div className="mt-3 space-y-1 text-sm">
                  <div className="flex justify-between"><span>Seated:</span> <span className="font-medium">{comparison.seated2}</span></div>
                  <div className="flex justify-between"><span>Unallocated:</span> <span className="font-medium text-destructive">{comparison.unallocated2}</span></div>
                </div>
              </div>
            </div>

            <div className="flex gap-2 items-center">
              <Badge variant="outline" className="bg-blue-50 text-blue-700 hover:bg-blue-50">{comparison.moved} Moved</Badge>
              <Badge variant="outline" className="bg-emerald-50 text-emerald-700 hover:bg-emerald-50">{comparison.newlySeated} Newly Seated</Badge>
              <Badge variant="outline" className="bg-rose-50 text-rose-700 hover:bg-rose-50">{comparison.unseated} Unseated</Badge>
              <span className="text-sm text-muted-foreground ml-auto">
                {comparison.changes.length === 0 ? "No changes in student positions." : `${comparison.changes.length} total changes`}
              </span>
            </div>

            {comparison.changes.length > 0 && (
              <div className="flex-1 overflow-hidden border rounded-xl">
                <ScrollArea className="h-[40vh]">
                  <Table>
                    <TableHeader className="bg-muted/50 sticky top-0">
                      <TableRow>
                        <TableHead>Student</TableHead>
                        <TableHead>Previous Location</TableHead>
                        <TableHead>New Location</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {comparison.changes.map((change, i) => (
                        <TableRow key={i}>
                          <TableCell className="font-medium">{change.studentName}</TableCell>
                          <TableCell className="text-muted-foreground">{change.from}</TableCell>
                          <TableCell>{change.to}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </div>
            )}
          </div>
        ) : (
          <div className="py-12 text-center text-muted-foreground">Unable to compare these exams. Ensure both have generated seating arrangements.</div>
        )}
      </DialogContent>
    </Dialog>
  );
}
