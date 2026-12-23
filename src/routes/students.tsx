import { useMemo, useState, useRef } from "react";
import { useEsas } from "@/lib/esas/store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Trash2, Plus, Upload, Download, Edit2, Check, X, Palette } from "lucide-react";
import { toast } from "sonner";
import type { Student } from "@/lib/esas/types";
import Papa from "papaparse";
import { useAuth } from "@/components/AuthProvider";
import { openUpgradePlan } from "@/components/UpgradePlanDialog";
import { ClassColorManagerModal } from "@/components/ClassColorManagerModal";
import { getContrastTextColor } from "@/lib/classColors";

export default function StudentsPage() {
  const { students, setStudents, loading, settings } = useEsas();
  const { profile } = useAuth();
  const isFree = profile?.subscriptionPlan === "Free";
  const limitReached = isFree && students.length >= 30;
  
  if (loading) {
    return (
      <div className="p-6 space-y-4 max-w-7xl mx-auto">
        <div className="flex justify-between items-start mb-6">
          <Skeleton className="h-10 w-48" />
          <div className="flex gap-2">
            <Skeleton className="h-10 w-28" />
            <Skeleton className="h-10 w-32" />
            <Skeleton className="h-10 w-32" />
          </div>
        </div>
        <Card>
          <CardHeader className="flex flex-row items-center gap-2">
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-10 w-48" />
          </CardHeader>
          <CardContent className="p-0">
            <div className="p-4 space-y-4">
              <Skeleton className="h-10 w-full bg-muted/50" />
              {Array.from({ length: 10 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const [q, setQ] = useState(""); 
  const [classFilter, setClassFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Partial<Student>>({ gender: "M", active: true });
  const [queuedStudents, setQueuedStudents] = useState<Student[]>([]);
  const [importPreview, setImportPreview] = useState<Student[] | null>(null);
  const [editingPreviewId, setEditingPreviewId] = useState<string | null>(null);
  const [editPreviewData, setEditPreviewData] = useState<Partial<Student>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editData, setEditData] = useState<Partial<Student>>({});
  const [studentToDelete, setStudentToDelete] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [classColorModalOpen, setClassColorModalOpen] = useState(false);
  const [selectedClassForColor, setSelectedClassForColor] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const showDivisionColumn = Boolean(editingId) || students.some((student) => student.division?.trim());

  const uniqueClasses = useMemo(() => {
    return Array.from(new Set(students.map(s => s.classNumber))).sort((a, b) => 
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [students]);

  const filtered = useMemo(() => {
    return students.filter((s) => {
      if (classFilter !== "all" && s.classNumber !== classFilter) return false;
      if (!q) return true;
      const t = q.toLowerCase();
      return s.name.toLowerCase().includes(t) || s.admissionNo.toLowerCase().includes(t) || s.classNumber.toLowerCase().includes(t) || (s.division || "").toLowerCase().includes(t);
    });
  }, [students, q, classFilter]);

  const queueCurrentStudent = () => {
    const admissionNo = form.admissionNo?.trim();
    const name = form.name?.trim();
    const classNumber = form.classNumber?.trim();

    if (!name || !admissionNo || !classNumber) {
      toast.error("Name, admission no, and class number required");
      return;
    }

    if (!/^\d+$/.test(classNumber)) {
      toast.error("Class number must contain digits only");
      return;
    }

    if (isFree && students.length + queuedStudents.length + 1 > 30) {
      toast.error("Free plan limit reached (max 30 students). Please upgrade to add more.", {
        action: { label: "Buy Plan", onClick: () => openUpgradePlan() }
      });
      return;
    }

    const isDupInStore = students.some(
      s => s.admissionNo.trim().toLowerCase() === admissionNo.toLowerCase()
    );
    const isDupInQueue = queuedStudents.some(
      s => s.admissionNo.trim().toLowerCase() === admissionNo.toLowerCase()
    );

    if (isDupInStore) {
      toast.error(`Admission number "${admissionNo}" already exists in students`);
      return;
    }
    if (isDupInQueue) {
      toast.error(`Admission number "${admissionNo}" is already added to the batch`);
      return;
    }

    const s: Student = {
      id: `stu_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      admissionNo,
      name,
      classNumber,
      division: form.division?.trim() || undefined,
      gender: "M",
      registerNo: form.registerNo?.trim(),
      active: true,
    };

    setQueuedStudents(prev => [...prev, s]);
    toast.success(`Added ${name} to list (${queuedStudents.length + 1} ready)`);

    setForm({
      admissionNo: "",
      name: "",
      classNumber: form.classNumber,
      division: form.division,
      gender: "M",
      active: true,
    });
  };

  const removeQueuedStudent = (id: string) => {
    setQueuedStudents(prev => prev.filter(s => s.id !== id));
  };

  const saveAllStudents = () => {
    const finalBatch = [...queuedStudents];

    const admissionNo = form.admissionNo?.trim();
    const name = form.name?.trim();
    const classNumber = form.classNumber?.trim();

    if (name && admissionNo && classNumber) {
      if (!/^\d+$/.test(classNumber)) {
        toast.error("Class number must contain digits only");
        return;
      }
      const isDupInStore = students.some(
        s => s.admissionNo.trim().toLowerCase() === admissionNo.toLowerCase()
      );
      const isDupInQueue = queuedStudents.some(
        s => s.admissionNo.trim().toLowerCase() === admissionNo.toLowerCase()
      );

      if (isDupInStore) {
        toast.error(`Admission number "${admissionNo}" already exists in students`);
        return;
      }
      if (isDupInQueue) {
        toast.error(`Admission number "${admissionNo}" is already in the list`);
        return;
      }

      finalBatch.push({
        id: `stu_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        admissionNo,
        name,
        classNumber,
        division: form.division?.trim() || undefined,
        gender: "M",
        registerNo: form.registerNo?.trim(),
        active: true,
      });
    } else if (finalBatch.length === 0) {
      if (!name || !admissionNo || !classNumber) {
        toast.error("Name, admission no, and class number required");
        return;
      }
    }

    if (finalBatch.length === 0) {
      toast.error("No students to add");
      return;
    }

    if (isFree && students.length + finalBatch.length > 30) {
      toast.error(`Free plan limit reached (max 30 students). Cannot add ${finalBatch.length} students (you have ${students.length}). Please upgrade.`, {
        action: { label: "Buy Plan", onClick: () => openUpgradePlan() }
      });
      return;
    }

    setStudents([...students, ...finalBatch]);
    toast.success(finalBatch.length === 1 ? "Student added successfully" : `Added ${finalBatch.length} students successfully`);
    setQueuedStudents([]);
    setForm({ gender: "M", active: true });
    setOpen(false);
  };

  const remove = (id: string) => {
    setStudents(students.filter((s) => s.id !== id));
    setSelectedIds((prev) => prev.filter((item) => item !== id));
  };

  const isAllSelected = filtered.length > 0 && filtered.every((s) => selectedIds.includes(s.id));

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filtered.some((s) => s.id === id)));
    } else {
      const filteredIds = filtered.map((s) => s.id);
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const toggleSelectStudent = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    setStudents(students.filter((s) => !selectedIds.includes(s.id)));
    setSelectedIds([]);
    setIsBulkDeleteOpen(false);
    toast.success(`Successfully deleted ${count} ${count === 1 ? "student" : "students"}`);
  };

  const downloadTemplate = () => {
    const csv = "admissionNo,name,classNumber,division\n1001,John Doe,10,A\n1002,Jane Smith,10,B";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "student_template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const commitImport = () => {
    if (!importPreview) return;
    const finalImport = editingPreviewId
      ? importPreview.map(s => s.id === editingPreviewId ? { ...s, ...editPreviewData } as Student : s)
      : importPreview;

    if (finalImport.some(s => !s.name?.trim() || !/^\d+$/.test(s.classNumber?.trim() || ""))) {
      toast.error("Each student needs a name and a numeric class number");
      return;
    }

    const existingAdmNos = new Set(students.map(s => s.admissionNo.trim().toLowerCase()));
    const seen = new Set<string>();
    const uniqueToImport: Student[] = [];
    let dups = 0;

    for (const item of finalImport) {
      const adm = item.admissionNo?.trim().toLowerCase();
      if (!adm || existingAdmNos.has(adm) || seen.has(adm)) {
        dups++;
      } else {
        seen.add(adm);
        uniqueToImport.push(item);
      }
    }

    if (uniqueToImport.length === 0) {
      toast.error("No students to import (all have duplicate or invalid admission numbers)");
      return;
    }

    if (isFree && students.length + uniqueToImport.length > 30) {
      toast.error(`Free plan limit reached (max 30 students). Cannot import ${uniqueToImport.length} students (you have ${students.length}). Please upgrade.`, {
        action: { label: "Buy Plan", onClick: () => openUpgradePlan() }
      });
      return;
    }

    setStudents([...students, ...uniqueToImport]);
    if (dups > 0) {
      toast.success(`Imported ${uniqueToImport.length} students (${dups} duplicates skipped)`);
    } else {
      toast.success(`Imported ${uniqueToImport.length} students successfully`);
    }
    setImportPreview(null);
    setEditingPreviewId(null);
    setEditPreviewData({});
  };

  const startPreviewEdit = (s: Student) => {
    if (editingPreviewId && editingPreviewId !== s.id) {
      toast.error("Save or cancel the current edit first");
      return;
    }
    setEditingPreviewId(s.id);
    setEditPreviewData({ ...s });
  };

  const savePreviewEdit = () => {
    if (!editingPreviewId) return;
    const admissionNo = editPreviewData.admissionNo?.trim();
    const name = editPreviewData.name?.trim();
    const classNumber = editPreviewData.classNumber?.trim();

    if (!admissionNo || !name || !classNumber) {
      toast.error("Admission number, name, and class cannot be empty");
      return;
    }

    if (!/^\d+$/.test(classNumber)) {
      toast.error("Class number must contain digits only");
      return;
    }

    const dupInExisting = students.some(
      s => s.admissionNo.trim().toLowerCase() === admissionNo.toLowerCase()
    );
    const dupInPreview = importPreview?.some(
      s => s.id !== editingPreviewId && s.admissionNo.trim().toLowerCase() === admissionNo.toLowerCase()
    );

    if (dupInExisting) {
      toast.error(`Admission number "${admissionNo}" already exists in existing students`);
      return;
    }
    if (dupInPreview) {
      toast.error(`Admission number "${admissionNo}" is duplicated in the import list`);
      return;
    }

    setImportPreview(prev => 
      prev ? prev.map(s => s.id === editingPreviewId ? { ...s, ...editPreviewData, admissionNo, name, classNumber } as Student : s) : null
    );
    setEditingPreviewId(null);
    setEditPreviewData({});
  };

  const cancelPreviewEdit = () => {
    setEditingPreviewId(null);
    setEditPreviewData({});
  };

  const startEdit = (s: Student) => {
    if (editingId && editingId !== s.id) {
      toast.error("Save or cancel the current edit first");
      return;
    }
    setEditingId(s.id);
    setEditData({ ...s });
  };

  const saveEdit = () => {
    if (!editingId) return;
    const admissionNo = editData.admissionNo?.trim();
    const name = editData.name?.trim();
    const classNumber = editData.classNumber?.trim();

    if (!admissionNo || !name || !classNumber) {
      toast.error("Admission number, name, and class cannot be empty");
      return;
    }

    if (!/^\d+$/.test(classNumber)) {
      toast.error("Class number must contain digits only");
      return;
    }

    const isDuplicate = students.some(
      s => s.id !== editingId && s.admissionNo.trim().toLowerCase() === admissionNo.toLowerCase()
    );
    if (isDuplicate) {
      toast.error(`Admission number "${admissionNo}" already exists`);
      return;
    }

    setStudents(students.map(s => s.id === editingId ? { ...s, ...editData, admissionNo, name, classNumber } as Student : s));
    setEditingId(null);
    setEditData({});
    toast.success("Student updated");
  };

  const deletePreviewRow = (id: string) => {
    if (editingPreviewId === id) {
      setEditingPreviewId(null);
      setEditPreviewData({});
    }
    setImportPreview(prev => prev ? prev.filter(s => s.id !== id) : null);
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const data = results.data as any[];
        const newStudents: Student[] = [];
        let errors = 0;
        const existingAdmNos = new Set(students.map(s => s.admissionNo.trim().toLowerCase()));
        const seenInFile = new Set<string>();
        let duplicateCount = 0;

        data.forEach((row) => {
          const admissionNo = row.admissionNo?.trim();
          const name = row.name?.trim();
          const genderStr = row["gender(M/F)"]?.trim()?.toUpperCase();
          const gender = genderStr === "F" ? "F" : "M";
          // Support 'classNumber' or 'className' in the CSV for backwards compat
          const classNumber = row.classNumber?.trim() || row.className?.trim();

          if (!admissionNo || !name || !classNumber || !/^\d+$/.test(classNumber)) {
            errors++;
            return;
          }

          const admLower = admissionNo.toLowerCase();
          if (existingAdmNos.has(admLower) || seenInFile.has(admLower)) {
            duplicateCount++;
            return;
          }
          seenInFile.add(admLower);

          newStudents.push({
            id: `stu_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
            admissionNo,
            name,
            gender,
            classNumber,
            division: row.division?.trim() || undefined,
            active: true,
          });
        });

        if (newStudents.length > 0) {
          setImportPreview(newStudents);
        } else {
          toast.error("No valid student records found in the file", {
            description: "Check if your headers match the required format.",
            action: {
              label: "Download Sample",
              onClick: () => downloadTemplate(),
            },
            duration: 7000,
          });
        }
        if (errors > 0) {
          toast.error(`Skipped ${errors} rows due to missing fields or a non-numeric class number.`);
        }
        if (duplicateCount > 0) {
          toast.warning(`Skipped ${duplicateCount} rows with duplicate admission numbers.`);
        }
        
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      },
    });
  };

  return (
    <div className="p-6 space-y-4 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Students</h1>
          <p className="text-sm text-muted-foreground">{students.length} total · {students.filter(s=>s.active !== false).length} active</p>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <input type="file" accept=".csv" className="hidden" ref={fileInputRef} onChange={handleUpload} />
          {students.length > 0 && (
            <Button
              variant="outline"
              className="flex-1 sm:flex-none border-primary/20 hover:bg-primary/5 text-foreground"
              onClick={() => {
                setSelectedClassForColor(null);
                setClassColorModalOpen(true);
              }}
            >
              <Palette className="h-4 w-4 sm:mr-1.5 text-primary" /> <span className="sm:inline">Class Colors</span>
            </Button>
          )}
          <Button variant="outline" className="flex-1 sm:flex-none" onClick={downloadTemplate}>
            <Download className="h-4 w-4 sm:mr-1" /> <span className=" sm:inline">Template</span>
          </Button>
          <Button variant="outline" className="flex-1 sm:flex-none" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-4 w-4 sm:mr-1" /> <span className=" sm:inline">Import Excel Data</span>
          </Button>
          <Sheet
            open={open}
            onOpenChange={(isOpen) => {
              setOpen(isOpen);
              if (!isOpen) {
                setForm({ gender: "M", active: true });
                setQueuedStudents([]);
              }
            }}
          >
            <SheetTrigger asChild>
              <Button className="flex-1 sm:flex-none"><Plus className="h-4 w-4 sm:mr-1" /> <span className=" sm:inline">Add Student</span></Button>
            </SheetTrigger>
            <SheetContent className="overflow-y-auto w-full sm:max-w-md">
              <SheetHeader>
                <div className="flex items-center justify-between">
                  <SheetTitle>New student</SheetTitle>
                  {queuedStudents.length > 0 && (
                    <Badge variant="secondary" className="font-semibold text-xs">
                      {queuedStudents.length} in batch
                    </Badge>
                  )}
                </div>
              </SheetHeader>
              <div className="grid gap-4 py-4">
                <div>
                  <Label>Admission No <span className="text-destructive">*</span></Label>
                  <Input
                    value={form.admissionNo ?? ""}
                    onChange={(e) => setForm({ ...form, admissionNo: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        queueCurrentStudent();
                      }
                    }}
                    placeholder="e.g. 1001"
                  />
                  {Boolean(
                    form.admissionNo?.trim() && (
                      students.some(s => s.admissionNo.trim().toLowerCase() === form.admissionNo?.trim().toLowerCase()) ||
                      queuedStudents.some(s => s.admissionNo.trim().toLowerCase() === form.admissionNo?.trim().toLowerCase())
                    )
                  ) && (
                    <p className="text-xs text-destructive mt-1 font-medium">This admission number already exists.</p>
                  )}
                </div>
                <div>
                  <Label>Name <span className="text-destructive">*</span></Label>
                  <Input
                    placeholder="e.g. John Doe"
                    value={form.name ?? ""}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        queueCurrentStudent();
                      }
                    }}
                  />
                </div>
                <div>
                  <Label>Class Number <span className="text-destructive">*</span></Label>
                  <Input
                    list="class-suggestions"
                    inputMode="numeric"
                    placeholder="e.g. 10"
                    value={form.classNumber ?? ""}
                    onChange={(e) => setForm({ ...form, classNumber: e.target.value.replace(/\D/g, "") })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        queueCurrentStudent();
                      }
                    }}
                  />
                  <datalist id="class-suggestions">
                    {uniqueClasses.filter(c => /^\d+$/.test(c)).map(c => <option key={c} value={c} />)}
                  </datalist>
                </div>

                <div>
                  <Label htmlFor="student-division">Division (optional)</Label>
                  <Input id="student-division" placeholder="e.g. A" value={form.division ?? ""} onChange={(e) => setForm({ ...form, division: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); queueCurrentStudent(); } }} />
                </div>

                {queuedStudents.length > 0 && (
                  <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-bold">
                          {queuedStudents.length}
                        </span>
                        Staged for Import
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 text-[11px] text-muted-foreground hover:text-destructive px-1.5"
                        onClick={() => setQueuedStudents([])}
                      >
                        Clear List
                      </Button>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                      {queuedStudents.map((qs, idx) => (
                        <div
                          key={qs.id}
                          className="flex items-center justify-between text-xs bg-background border rounded-md px-2.5 py-1.5 shadow-2xs hover:border-border/80 transition-colors"
                        >
                          <div className="min-w-0 flex-1 flex items-center gap-2">
                            <span className="text-muted-foreground font-mono text-[11px]">#{idx + 1}</span>
                            <span className="font-semibold truncate max-w-[100px]">{qs.name}</span>
                            <Badge variant="outline" className="text-[10px] h-4 px-1 py-0 font-mono">
                              {qs.admissionNo}
                            </Badge>
                            <span className="text-muted-foreground text-[11px]">Class {qs.classNumber}{qs.division ? ` / ${qs.division}` : ""}</span>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-muted-foreground hover:text-destructive shrink-0 ml-1"
                            onClick={() => removeQueuedStudent(qs.id)}
                            title="Remove from batch"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full border-primary/30 hover:bg-primary/5 text-foreground font-medium"
                    onClick={queueCurrentStudent}
                  >
                    <Plus className="h-4 w-4 mr-1.5 text-primary" /> Add Another Student
                  </Button>
                  <Button
                    type="button"
                    className="w-full font-semibold"
                    onClick={saveAllStudents}
                  >
                    {queuedStudents.length > 0 ? (
                      form.name?.trim() && form.admissionNo?.trim() && form.classNumber?.trim() ? (
                        `Add All (${queuedStudents.length + 1} Students)`
                      ) : (
                        `Add ${queuedStudents.length} ${queuedStudents.length === 1 ? "Student" : "Students"}`
                      )
                    ) : (
                      "Add Student"
                    )}
                  </Button>
                </div>
              </div>
            </SheetContent>
          </Sheet>

          <ClassColorManagerModal
            open={classColorModalOpen}
            onOpenChange={setClassColorModalOpen}
            selectedClass={selectedClassForColor}
          />

          <Dialog open={importPreview !== null} onOpenChange={(open) => {
            if (!open) {
              setImportPreview(null);
              setEditingPreviewId(null);
              setEditPreviewData({});
            }
          }}>
            <DialogContent className="max-w-3xl max-h-[80vh] flex flex-col">
              <DialogHeader><DialogTitle>Confirm Import</DialogTitle></DialogHeader>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2 px-3 bg-muted/40 border rounded-md text-xs text-muted-foreground my-1">
                <span>
                  You are about to import <strong>{importPreview?.length}</strong> students.
                </span>
                <div className="flex items-center gap-1.5 text-xs shrink-0">
                  <span>Not matching your data?</span>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-primary underline text-xs font-semibold inline-flex items-center gap-1"
                    onClick={downloadTemplate}
                  >
                    <Download className="h-3 w-3" /> Download sample data
                  </Button>
                </div>
              </div>
              <div className="flex-1 overflow-auto border rounded-md">
                <table className="w-full text-sm">
                  <thead className="bg-muted sticky top-0 z-10">
                    <tr className="text-left">
                      <th className="px-4 py-2 font-medium">Admission</th>
                      <th className="px-4 py-2 font-medium">Name</th>
                      <th className="px-4 py-2 font-medium">Class</th>
                      <th className="px-4 py-2 font-medium">Division</th>
                      <th className="px-4 py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {importPreview?.slice(0, 100).map((s) => (
                      <tr key={s.id} className="border-t hover:bg-muted/30">
                        <td className="px-4 py-2 font-mono text-xs">
                          {editingPreviewId === s.id ? (
                            <Input
                              className="h-7 text-xs px-2 w-20"
                              value={editPreviewData.admissionNo ?? ""}
                              onChange={e => setEditPreviewData({...editPreviewData, admissionNo: e.target.value})}
                              onKeyDown={e => e.key === "Enter" && savePreviewEdit()}
                            />
                          ) : s.admissionNo}
                        </td>
                        <td className="px-4 py-2">
                          {editingPreviewId === s.id ? (
                            <Input
                              className="h-7 text-xs px-2 w-32"
                              value={editPreviewData.name ?? ""}
                              onChange={e => setEditPreviewData({...editPreviewData, name: e.target.value})}
                              onKeyDown={e => e.key === "Enter" && savePreviewEdit()}
                            />
                          ) : s.name}
                        </td>
                        <td className="px-4 py-2 font-semibold">
                          {editingPreviewId === s.id ? (
                            <Input
                              className="h-7 text-xs px-2 w-20"
                              value={editPreviewData.classNumber ?? ""}
                              inputMode="numeric"
                              onChange={e => setEditPreviewData({...editPreviewData, classNumber: e.target.value.replace(/\D/g, "")})}
                              onKeyDown={e => e.key === "Enter" && savePreviewEdit()}
                            />
                          ) : (
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs ${
                                settings?.classColors?.[s.classNumber] ? "font-bold shadow-2xs" : "text-muted-foreground"
                              }`}
                              style={
                                settings?.classColors?.[s.classNumber]
                                  ? {
                                      backgroundColor: settings.classColors[s.classNumber],
                                      color: getContrastTextColor(settings.classColors[s.classNumber]),
                                    }
                                  : undefined
                              }
                            >
                              {s.classNumber}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2">{editingPreviewId === s.id ? <Input aria-label="Division" className="h-7 text-xs px-2 w-20" value={editPreviewData.division ?? ""} onChange={e => setEditPreviewData({...editPreviewData, division: e.target.value})} onKeyDown={e => e.key === "Enter" && savePreviewEdit()} /> : (s.division || "-")}</td>
                        <td className="px-4 py-2 text-right w-24">
                          {editingPreviewId === s.id ? (
                            <div className="flex gap-1 justify-end">
                              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={savePreviewEdit} title="Save row"><Check className="h-4 w-4 text-green-600" /></Button>
                              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={cancelPreviewEdit} title="Cancel"><X className="h-4 w-4" /></Button>
                            </div>
                          ) : (
                            <div className="flex gap-1 justify-end">
                              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => startPreviewEdit(s)} title="Edit row"><Edit2 className="h-4 w-4" /></Button>
                              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => deletePreviewRow(s.id)} title="Delete row"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                    {(importPreview?.length ?? 0) > 100 && (
                      <tr><td colSpan={5} className="text-center text-muted-foreground py-2 text-xs">... and {(importPreview?.length ?? 0) - 100} more rows</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              <DialogFooter className="mt-4">
                <Button variant="outline" onClick={() => {
                  setImportPreview(null);
                  setEditingPreviewId(null);
                  setEditPreviewData({});
                }}>Cancel</Button>
                <Button onClick={commitImport}>Confirm Import</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full sm:w-auto flex-1">
            <Input placeholder="Search by name, admission no, or class…" value={q} onChange={(e) => setQ(e.target.value)} className="w-full sm:max-w-xs" />
            <Select value={classFilter} onValueChange={setClassFilter}>
              <SelectTrigger className="w-full sm:w-48"><SelectValue placeholder="All classes" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All classes</SelectItem>
                {uniqueClasses.map((c) => {
                  const clr = settings?.classColors?.[c];
                  return (
                    <SelectItem key={c} value={c}>
                      <div className="flex items-center gap-2">
                        {clr && <span className="w-2.5 h-2.5 rounded-full inline-block shrink-0 shadow-2xs" style={{ backgroundColor: clr }} />}
                        <span>{c}</span>
                      </div>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2 bg-destructive/10 border border-destructive/20 text-destructive px-3 py-1.5 rounded-lg text-xs font-semibold animate-in fade-in zoom-in-95 duration-150">
              <span>{selectedIds.length} selected</span>
              <Button
                size="sm"
                variant="destructive"
                className="h-7 text-xs px-2.5 gap-1 shadow-2xs font-semibold cursor-pointer"
                onClick={() => setIsBulkDeleteOpen(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Selected</span>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs px-2 text-muted-foreground hover:text-foreground cursor-pointer"
                onClick={() => setSelectedIds([])}
              >
                Deselect
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-auto max-h-[65vh]">
            <table className="w-full text-sm">
              <thead className="bg-muted sticky top-0 z-10">
                <tr className="text-left">
                  <th className="w-10 px-3 py-2 text-center">
                    <Checkbox
                      className="rounded-full h-4 w-4 border-muted-foreground/40 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground transition-all cursor-pointer"
                      checked={isAllSelected}
                      onCheckedChange={toggleSelectAll}
                      aria-label="Select all students"
                    />
                  </th>
                  <th className="px-4 py-2 font-medium">Admission</th>
                  <th className="px-4 py-2 font-medium">Name</th>
                  <th className="px-4 py-2 font-medium">Class</th>
                  {showDivisionColumn && <th className="px-4 py-2 font-medium">Division</th>}
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => {
                  const classColor = settings?.classColors?.[s.classNumber];
                  const isSelected = selectedIds.includes(s.id);
                  return (
                    <tr key={s.id} className={`border-t hover:bg-muted/30 transition-colors ${isSelected ? "bg-primary/5" : ""}`}>
                      <td className="w-10 px-3 py-2 text-center">
                        <Checkbox
                          className="rounded-full h-4 w-4 border-muted-foreground/40 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground transition-all cursor-pointer"
                          checked={isSelected}
                          onCheckedChange={() => toggleSelectStudent(s.id)}
                          aria-label={`Select ${s.name}`}
                        />
                      </td>
                      <td className="px-4 py-2 font-mono text-xs">
                        {editingId === s.id ? (
                          <Input className="h-7 text-xs px-2 w-20" value={editData.admissionNo || ""} onChange={e => setEditData({...editData, admissionNo: e.target.value})} onKeyDown={e => e.key === "Enter" && saveEdit()} />
                        ) : s.admissionNo}
                      </td>
                      <td className="px-4 py-2">
                        {editingId === s.id ? (
                          <Input className="h-7 text-xs px-2 w-32" value={editData.name || ""} onChange={e => setEditData({...editData, name: e.target.value})} onKeyDown={e => e.key === "Enter" && saveEdit()} />
                        ) : s.name}
                      </td>
                      <td className="px-4 py-2">
                        {editingId === s.id ? (
                          <Input className="h-7 text-xs px-2 w-20" value={editData.classNumber || ""} inputMode="numeric" onChange={e => setEditData({...editData, classNumber: e.target.value.replace(/\D/g, "")})} onKeyDown={e => e.key === "Enter" && saveEdit()} />
                        ) : (
                          <div className="flex items-center gap-1.5">
                            {classColor ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedClassForColor(s.classNumber);
                                  setClassColorModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold shadow-2xs hover:opacity-85 transition-all cursor-pointer border border-black/10"
                                style={{
                                  backgroundColor: classColor,
                                  color: getContrastTextColor(classColor),
                                }}
                                title={`Class ${s.classNumber} (Click to change color)`}
                              >
                                {s.classNumber}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedClassForColor(s.classNumber);
                                  setClassColorModalOpen(true);
                                }}
                                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs font-semibold px-1.5 py-0.5 rounded hover:bg-muted/70 transition-colors cursor-pointer group"
                                title={`Class ${s.classNumber} (Click to set color)`}
                              >
                                <span>{s.classNumber}</span>
                                <Palette className="h-3 w-3 opacity-0 group-hover:opacity-70 transition-opacity text-primary" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      {showDivisionColumn && <td className="px-4 py-2">{editingId === s.id ? <Input aria-label="Division" className="h-7 text-xs px-2 w-20" value={editData.division ?? ""} onChange={e => setEditData({...editData, division: e.target.value})} onKeyDown={e => e.key === "Enter" && saveEdit()} /> : (s.division || "-")}</td>}
                      <td className="px-4 py-2">
                        {editingId === s.id ? (
                          <Select value={editData.active !== false ? "true" : "false"} onValueChange={(v) => setEditData({ ...editData, active: v === "true" })}>
                            <SelectTrigger className="h-7 text-xs w-24"><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value="true">Active</SelectItem><SelectItem value="false">Inactive</SelectItem></SelectContent>
                          </Select>
                        ) : (
                          <Badge variant={s.active !== false ? "default" : "secondary"} className={s.active !== false ? "bg-green-600/10 text-green-600 hover:bg-green-600/20 border-green-600/20" : ""}>
                            {s.active !== false ? "Active" : "Inactive"}
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right w-24">
                        {editingId === s.id ? (
                          <div className="flex gap-1 justify-end">
                            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={saveEdit}><Check className="h-4 w-4 text-green-600" /></Button>
                            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditingId(null)}><X className="h-4 w-4" /></Button>
                          </div>
                        ) : (
                          <div className="flex gap-1 justify-end">
                            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => startEdit(s)}><Edit2 className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setStudentToDelete(s.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr><td colSpan={showDivisionColumn ? 7 : 6} className="text-center text-muted-foreground py-8">No students found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Single Student Delete Confirmation */}
      <AlertDialog open={studentToDelete !== null} onOpenChange={(open) => !open && setStudentToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the student's record from the system.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => {
                if (studentToDelete) {
                  remove(studentToDelete);
                  setStudentToDelete(null);
                }
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Confirmation */}
      <AlertDialog open={isBulkDeleteOpen} onOpenChange={setIsBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selectedIds.length} {selectedIds.length === 1 ? "Student" : "Students"}?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the {selectedIds.length} selected student {selectedIds.length === 1 ? "record" : "records"} from the system.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleBulkDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 font-semibold"
            >
              Delete {selectedIds.length} {selectedIds.length === 1 ? "Student" : "Students"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
