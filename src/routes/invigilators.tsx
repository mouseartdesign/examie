import { useState, useMemo, useRef } from "react";
import { useEsas } from "@/lib/esas/store";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  UserCheck,
  Plus,
  Trash2,
  Edit2,
  Upload,
  Download,
  Search,
  Users,
  CheckCircle2,
  Mail,
  FileSpreadsheet,
  Check,
  X,
  Link2,
  Copy,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import type { Invigilator } from "@/lib/esas/types";
import Papa from "papaparse";
import { useAuth } from "@/components/AuthProvider";
import { openUpgradePlan } from "@/components/UpgradePlanDialog";
import { apiFetch } from "@/lib/neon";

export default function InvigilatorsPage() {
  const { invigilators, setInvigilators, addInvigilator, updateInvigilator, deleteInvigilator, exams, examinationPeriods, loading } = useEsas();
  const { profile } = useAuth();
  const isFree = profile?.subscriptionPlan === "Free";
  const [isPortalOpen, setIsPortalOpen] = useState(false);
  const [portalSlug, setPortalSlug] = useState("");
  const [portalEnabled, setPortalEnabled] = useState(false);
  const [institutionPin, setInstitutionPin] = useState("");
  const [pinConfigured, setPinConfigured] = useState(false);
  const [portalSaving, setPortalSaving] = useState(false);

  const openPortalSettings = async () => {
    setIsPortalOpen(true);
    try {
      const result = await apiFetch("/invigilator-portal");
      setPortalSlug(result.portal?.slug || "institution");
      setPortalEnabled(Boolean(result.portal?.enabled));
      setPinConfigured(Boolean(result.portal?.pin_configured));
      setInstitutionPin("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to load portal settings");
    }
  };

  const savePortal = async () => {
    if (institutionPin && !/^\d{6}$/.test(institutionPin)) return toast.error("PIN must contain exactly 6 digits");
    setPortalSaving(true);
    try {
      const result = await apiFetch("/invigilator-portal", { method: "PUT", body: JSON.stringify({ enabled: portalEnabled, pin: institutionPin || undefined }) });
      setPinConfigured(Boolean(result.portal?.pin_configured));
      setInstitutionPin("");
      toast.success(portalEnabled ? "Duty portal enabled" : "Duty portal settings saved");
      setIsPortalOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save portal");
    } finally {
      setPortalSaving(false);
    }
  };

  // Directory state
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  // Inline table row edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editData, setEditData] = useState<Partial<Invigilator>>({});

  // Add / Edit Modal state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingInvigilator, setEditingInvigilator] = useState<Invigilator | null>(null);
  const [queuedInvigilators, setQueuedInvigilators] = useState<Invigilator[]>([]);
  const [formData, setFormData] = useState<{
    name: string;
    designation: string;
    email: string;
    active: boolean;
  }>({
    name: "",
    designation: "",
    email: "",
    active: true,
  });

  // Delete modal state
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);

  // CSV Import State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importPreview, setImportPreview] = useState<Invigilator[] | null>(null);

  // Duty count lookup: invigilatorId -> number of exam halls assigned across all exams
  const dutyCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    const referencedExamIds = new Set(
      examinationPeriods.flatMap((period) => period.timetable.map((entry) => entry.examId).filter(Boolean) as string[])
    );
    const countedAssignments = new Set<string>();
    invigilators.forEach((inv) => (counts[inv.id] = 0));
    exams.forEach((ex) => {
      const isPeriodExam = Boolean(ex.periodId || ex.timetableEntryId);
      if (isPeriodExam && !referencedExamIds.has(String(ex.id))) return;
      if (ex.invigilatorAssignments) {
        Object.entries(ex.invigilatorAssignments).forEach(([hallId, invIds]) => {
          invIds.forEach((id) => {
            const assignmentKey = `${ex.id}:${hallId}:${id}`;
            if (countedAssignments.has(assignmentKey)) return;
            countedAssignments.add(assignmentKey);
            counts[id] = (counts[id] || 0) + 1;
          });
        });
      }
    });
    return counts;
  }, [invigilators, exams, examinationPeriods]);

  // Filtered invigilators for directory table
  const filteredInvigilators = useMemo(() => {
    return invigilators.filter((inv) => {
      if (statusFilter === "active" && !inv.active) return false;
      if (statusFilter === "inactive" && inv.active) return false;
      if (!searchQuery.trim()) return true;

      const q = searchQuery.toLowerCase();
      return (
        inv.name.toLowerCase().includes(q) ||
        (inv.designation && inv.designation.toLowerCase().includes(q)) ||
        (inv.email && inv.email.toLowerCase().includes(q))
      );
    });
  }, [invigilators, statusFilter, searchQuery]);

  const isAllSelected = filteredInvigilators.length > 0 &&
    filteredInvigilators.every((inv) => selectedIds.includes(inv.id));

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredInvigilators.some((inv) => inv.id === id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredInvigilators.map((inv) => inv.id)])));
    }
  };

  const toggleSelectInvigilator = (id: string) => {
    setSelectedIds((prev) => prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]);
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    selectedIds.forEach((id) => deleteInvigilator(id));
    setSelectedIds([]);
    setIsBulkDeleteOpen(false);
    toast.success(`Successfully deleted ${count} ${count === 1 ? "invigilator" : "invigilators"}`);
  };

  // Handlers for Add / Edit
  const handleOpenAdd = () => {
    if (isFree && invigilators.length >= 3) {
      toast.error("Free plan limit reached (max 3 invigilators). Please upgrade to add more.", {
        action: { label: "Buy Plan", onClick: () => openUpgradePlan() }
      });
      return;
    }
    setEditingInvigilator(null);
    setFormData({
      name: "",
      designation: "",
      email: "",
      active: true,
    });
    setQueuedInvigilators([]);
    setIsAddOpen(true);
  };

  const startEdit = (inv: Invigilator) => {
    if (editingId && editingId !== inv.id) {
      setInvigilators(invigilators.map(item => item.id === editingId ? { ...item, ...editData } as Invigilator : item));
    }
    setEditingId(inv.id);
    setEditData({ ...inv });
  };

  const saveEdit = () => {
    if (!editingId) return;
    const name = editData.name?.trim();
    if (!name) {
      toast.error("Invigilator name cannot be empty");
      return;
    }

    const isDuplicate = invigilators.some(
      i => i.id !== editingId && i.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (isDuplicate) {
      toast.error(`An invigilator named "${name}" already exists`);
      return;
    }

    updateInvigilator({
      id: editingId,
      name,
      designation: editData.designation?.trim() || undefined,
      email: editData.email?.trim() || undefined,
      active: editData.active ?? true,
    });
    setEditingId(null);
    setEditData({});
    toast.success("Invigilator updated successfully");
  };

  const queueCurrentInvigilator = () => {
    const name = formData.name?.trim();
    const designation = formData.designation?.trim() || undefined;
    const email = formData.email?.trim() || undefined;
    const active = formData.active ?? true;

    if (!name) {
      toast.error("Invigilator name is required");
      return;
    }

    if (isFree && invigilators.length + queuedInvigilators.length + 1 > 3) {
      toast.error("Free plan limit reached (max 3 invigilators). Please upgrade to add more.", {
        action: { label: "Buy Plan", onClick: () => openUpgradePlan() }
      });
      return;
    }

    const isDupInStore = invigilators.some(
      i => i.name.trim().toLowerCase() === name.toLowerCase()
    );
    const isDupInQueue = queuedInvigilators.some(
      i => i.name.trim().toLowerCase() === name.toLowerCase()
    );

    if (isDupInStore) {
      toast.error(`An invigilator named "${name}" already exists`);
      return;
    }
    if (isDupInQueue) {
      toast.error(`"${name}" is already in the batch list`);
      return;
    }

    const newInv: Invigilator = {
      id: `inv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name,
      designation,
      email,
      active,
    };

    setQueuedInvigilators(prev => [...prev, newInv]);
    toast.success(`Added ${name} to list (${queuedInvigilators.length + 1} ready)`);

    setFormData({
      name: "",
      designation: formData.designation,
      email: "",
      active: true,
    });
  };

  const removeQueuedInvigilator = (id: string) => {
    setQueuedInvigilators(prev => prev.filter(i => i.id !== id));
  };

  const handleSaveInvigilator = (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (editingInvigilator) {
      if (!formData.name?.trim()) {
        toast.error("Invigilator name is required");
        return;
      }
      updateInvigilator({
        ...editingInvigilator,
        name: formData.name.trim(),
        designation: formData.designation.trim() || undefined,
        email: formData.email.trim() || undefined,
        active: formData.active ?? true,
      });
      toast.success("Invigilator updated successfully");
      setIsAddOpen(false);
      setEditingInvigilator(null);
      return;
    }

    const finalBatch = [...queuedInvigilators];
    const name = formData.name?.trim();
    const designation = formData.designation?.trim() || undefined;
    const email = formData.email?.trim() || undefined;
    const active = formData.active ?? true;

    if (name) {
      const isDupInStore = invigilators.some(
        i => i.name.trim().toLowerCase() === name.toLowerCase()
      );
      const isDupInQueue = queuedInvigilators.some(
        i => i.name.trim().toLowerCase() === name.toLowerCase()
      );

      if (isDupInStore) {
        toast.error(`An invigilator named "${name}" already exists`);
        return;
      }
      if (isDupInQueue) {
        toast.error(`"${name}" is already in the batch list`);
        return;
      }

      finalBatch.push({
        id: `inv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        name,
        designation,
        email,
        active,
      });
    } else if (finalBatch.length === 0) {
      toast.error("Invigilator name is required");
      return;
    }

    if (finalBatch.length === 0) {
      toast.error("No invigilators to add");
      return;
    }

    if (isFree && invigilators.length + finalBatch.length > 3) {
      toast.error(
        `Free plan allows maximum 3 invigilators (you currently have ${invigilators.length}). Adding ${finalBatch.length} invigilators exceeds the limit. Please upgrade.`,
        {
          action: { label: "Buy Plan", onClick: () => openUpgradePlan() },
        }
      );
      return;
    }

    setInvigilators([...invigilators, ...finalBatch]);
    toast.success(
      finalBatch.length === 1
        ? "Invigilator added successfully"
        : `Added ${finalBatch.length} invigilators successfully`
    );
    setQueuedInvigilators([]);
    setFormData({ name: "", designation: "", email: "", active: true });
    setIsAddOpen(false);
  };

  // CSV Import / Export Handlers
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const rows = results.data as any[];
        const parsedList: Invigilator[] = [];

        rows.forEach((row, idx) => {
          const name = row.name || row.Name || row["Teacher Name"] || row["Teacher"];
          if (name && String(name).trim()) {
            parsedList.push({
              id: `inv_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
              name: String(name).trim(),
              designation: (row.designation || row.Designation || row.Role || "").trim() || undefined,
              email: (row.email || row.Email || "").trim() || undefined,
              active: true,
            });
          }
        });

        if (parsedList.length === 0) {
          toast.error("No valid invigilators found in the file", {
            description: "Check if your headers match the required format.",
            action: {
              label: "Download Sample",
              onClick: () => downloadTemplate(),
            },
            duration: 7000,
          });
        } else {
          setImportPreview(parsedList);
        }
      },
      error: (err) => {
        toast.error(`CSV parsing error: ${err.message}`);
      },
    });

    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const commitImport = () => {
    if (!importPreview || importPreview.length === 0) return;
    if (isFree && invigilators.length + importPreview.length > 3) {
      toast.error(
        `Free plan allows maximum 3 invigilators (you currently have ${invigilators.length}). Cannot import ${importPreview.length} invigilators. Please upgrade.`,
        {
          action: { label: "Buy Plan", onClick: () => openUpgradePlan() },
        }
      );
      return;
    }
    setInvigilators([...invigilators, ...importPreview]);
    toast.success(`Successfully imported ${importPreview.length} invigilators!`);
    setImportPreview(null);
  };

  const downloadTemplate = () => {
    const csv = "name,designation,email\nDr. Sarah Johnson,Associate Professor,sarah@example.com\nProf. Alan Smith,,alan@example.com\nMs. Emily Davis,Lecturer,emily@example.com";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "invigilators_template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportInvigilatorsCSV = () => {
    if (invigilators.length === 0) {
      toast.error("No invigilators to export");
      return;
    }
    const csv = Papa.unparse(
      invigilators.map((inv) => ({
        Name: inv.name,
        Designation: inv.designation || "",
        Email: inv.email || "",
        Status: inv.active ? "Active" : "Inactive",
        DutiesAssigned: dutyCounts[inv.id] || 0,
      }))
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "invigilators_list.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        <Skeleton className="h-10 w-64 mb-4" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  const activeCount = invigilators.filter((i) => i.active).length;
  const totalDutyAssignments = Object.values(dutyCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Free Plan Usage Banner */}
      {isFree && (
        <div className="flex items-center justify-between p-3 rounded-lg border bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <span>
              Free plan limit: <strong>{invigilators.length}/3</strong> invigilators used. Upgrade to Premium for unlimited invigilators.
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

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2 flex-wrap">
            <span>Exam Invigilators</span>
            <Badge variant="secondary" className="text-xs font-semibold px-2 py-0.5">
              {invigilators.length} Total
            </Badge>
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage teaching faculty and staff eligible for exam hall invigilation duties.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <Button variant="outline" className="flex-1 sm:flex-none" onClick={openPortalSettings}>
            <Link2 className="h-4 w-4 sm:mr-1" /> <span className="sm:inline">Duty Portal</span>
          </Button>
          <Button variant="outline" className="flex-1 sm:flex-none" onClick={downloadTemplate} title="Download sample format">
            <Download className="h-4 w-4 sm:mr-1" /> <span className="sm:inline">Sample Data</span>
          </Button>
          <Button
            variant="outline"
            className="flex-1 sm:flex-none"
            onClick={() => {
              if (isFree && invigilators.length >= 3) {
                toast.error("Free plan limit reached (max 3 invigilators). Please upgrade to import more.", {
                  action: { label: "Buy Plan", onClick: () => openUpgradePlan() },
                });
                return;
              }
              fileInputRef.current?.click();
            }}
            title="Import invigilators"
          >
            <Upload className="h-4 w-4 sm:mr-1" /> <span className="sm:inline">Import Excel Data</span>
          </Button>
          <input type="file" ref={fileInputRef} onChange={handleFileChange} accept=".csv" className="hidden" />
          <Button onClick={handleOpenAdd} className="flex-1 sm:flex-none bg-emerald-600 hover:bg-emerald-700 text-white">
            <Plus className="h-4 w-4 sm:mr-1" /> <span className="sm:inline">Add Invigilator</span>
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      {/* <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Invigilators</p>
                <p className="text-2xl font-bold mt-1">{invigilators.length}</p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                <Users className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Active for Duty</p>
                <p className="text-2xl font-bold mt-1 text-emerald-600">{activeCount}</p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-600">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Duties Assigned</p>
                <p className="text-2xl font-bold mt-1 text-indigo-600">{totalDutyAssignments}</p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-600">
                <UserCheck className="h-5 w-5" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div> */}

      {/* Main Card: Invigilators Directory */}
      <Card>
        <CardHeader className="p-4 pb-2 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full sm:w-auto flex-1">
            {/* Search */}
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search name, designation, email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9 text-sm"
              />
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
                <SelectTrigger className="w-full sm:w-40 h-9 text-xs">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active Only</SelectItem>
                  <SelectItem value="inactive">Inactive Only</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2 bg-destructive/10 border border-destructive/20 text-destructive px-3 py-1.5 rounded-lg text-xs font-semibold animate-in fade-in zoom-in-95 duration-150 shrink-0">
              <span>{selectedIds.length} selected</span>
              <Button size="sm" variant="destructive" className="h-7 text-xs px-2.5 gap-1 shadow-2xs font-semibold" onClick={() => setIsBulkDeleteOpen(true)}>
                <Trash2 className="h-3.5 w-3.5" /> Delete Selected
              </Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs px-2 text-muted-foreground hover:text-foreground" onClick={() => setSelectedIds([])}>
                Deselect
              </Button>
            </div>
          )}
        </CardHeader>

        <CardContent className="p-0">
          {filteredInvigilators.length === 0 ? (
            <div className="py-16 text-center text-muted-foreground space-y-3">
              <UserCheck className="h-10 w-10 mx-auto text-muted-foreground/50" />
              <p className="text-sm font-medium">No invigilators found</p>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                Add invigilators manually or click "Import CSV" to upload a list.
              </p>
              <Button size="sm" variant="outline" onClick={handleOpenAdd}>
                <Plus className="h-4 w-4 mr-1.5" /> Add Invigilator
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase bg-muted/50 text-muted-foreground border-b font-semibold">
                  <tr>
                    <th className="w-10 px-3 py-3 text-center">
                      <Checkbox
                        className="rounded-full h-4 w-4 border-muted-foreground/40 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground"
                        checked={isAllSelected}
                        onCheckedChange={toggleSelectAll}
                        aria-label="Select all invigilators"
                      />
                    </th>
                    <th className="px-4 py-3">Invigilator Name</th>
                    <th className="px-4 py-3">Designation (Optional)</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3 text-center">Duties</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredInvigilators.map((inv) => {
                    const duties = dutyCounts[inv.id] || 0;
                    const isSelected = selectedIds.includes(inv.id);
                    return (
                      <tr key={inv.id} className={`hover:bg-muted/30 transition-colors ${isSelected ? "bg-primary/5" : ""}`}>
                        <td className="w-10 px-3 py-3.5 text-center">
                          <Checkbox
                            className="rounded-full h-4 w-4 border-muted-foreground/40 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground"
                            checked={isSelected}
                            onCheckedChange={() => toggleSelectInvigilator(inv.id)}
                            aria-label={`Select ${inv.name}`}
                          />
                        </td>
                        <td className="px-4 py-3.5">
                          {editingId === inv.id ? (
                            <Input
                              className="h-8 text-xs px-2 w-full max-w-[200px]"
                              value={editData.name || ""}
                              onChange={e => setEditData({ ...editData, name: e.target.value })}
                              onKeyDown={e => e.key === "Enter" && saveEdit()}
                              placeholder="Name"
                              autoFocus
                            />
                          ) : (
                            <div className="flex items-center gap-3">
                              <div className="h-8 w-8 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-xs shrink-0">
                                {inv.name.slice(0, 2).toUpperCase()}
                              </div>
                              <div className="font-medium text-foreground">{inv.name}</div>
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          {editingId === inv.id ? (
                            <Input
                              className="h-8 text-xs px-2 w-full max-w-[180px]"
                              value={editData.designation || ""}
                              onChange={e => setEditData({ ...editData, designation: e.target.value })}
                              onKeyDown={e => e.key === "Enter" && saveEdit()}
                              placeholder="Designation"
                            />
                          ) : inv.designation ? (
                            <Badge variant="secondary" className="font-normal text-xs">
                              {inv.designation}
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground italic">-</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-xs text-muted-foreground">
                          {editingId === inv.id ? (
                            <Input
                              className="h-8 text-xs px-2 w-full max-w-[200px]"
                              type="email"
                              value={editData.email || ""}
                              onChange={e => setEditData({ ...editData, email: e.target.value })}
                              onKeyDown={e => e.key === "Enter" && saveEdit()}
                              placeholder="Email"
                            />
                          ) : inv.email ? (
                            <div className="flex items-center gap-1.5">
                              <Mail className="h-3 w-3 text-muted-foreground/70" />
                              <span>{inv.email}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground italic">-</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-center">
                          <Badge
                            variant={duties > 0 ? "default" : "outline"}
                            className={duties > 0 ? "bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs" : "text-xs font-normal text-muted-foreground"}
                          >
                            {duties} {duties === 1 ? "duty" : "duties"}
                          </Badge>
                        </td>

                        <td className="px-4 py-3.5 text-center">
                          {editingId === inv.id ? (
                            <Select
                              value={editData.active !== false ? "true" : "false"}
                              onValueChange={(v) => setEditData({ ...editData, active: v === "true" })}
                            >
                              <SelectTrigger className="h-8 text-xs w-24 mx-auto"><SelectValue /></SelectTrigger>
                              <SelectContent><SelectItem value="true">Active</SelectItem><SelectItem value="false">Inactive</SelectItem></SelectContent>
                            </Select>
                          ) : (
                            <button
                              type="button"
                              onClick={() => updateInvigilator({ ...inv, active: !inv.active })}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium transition-colors ${
                                inv.active
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-400"
                                  : "bg-muted text-muted-foreground hover:bg-muted/80"
                              }`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${inv.active ? "bg-emerald-600" : "bg-muted-foreground"}`} />
                              {inv.active ? "Active" : "Inactive"}
                            </button>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          {editingId === inv.id ? (
                            <div className="flex gap-1 justify-end">
                              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={saveEdit} title="Save row"><Check className="h-4 w-4 text-green-600" /></Button>
                              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setEditingId(null)} title="Cancel"><X className="h-4 w-4" /></Button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                onClick={() => startEdit(inv)}
                                title="Edit Invigilator"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                onClick={() => setDeletingId(inv.id)}
                                title="Delete Invigilator"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Invigilator Sheet */}
      <Sheet
        open={isAddOpen}
        onOpenChange={(isOpen) => {
          setIsAddOpen(isOpen);
          if (!isOpen) {
            setEditingInvigilator(null);
            setFormData({ name: "", designation: "", email: "", active: true });
            setQueuedInvigilators([]);
          }
        }}
      >
        <SheetContent className="overflow-y-auto w-full sm:max-w-md">
          <SheetHeader>
            <div className="flex items-center justify-between">
              <SheetTitle>{editingInvigilator ? "Edit Invigilator" : "Add New Invigilator"}</SheetTitle>
              {!editingInvigilator && queuedInvigilators.length > 0 && (
                <Badge variant="secondary" className="font-semibold text-xs">
                  {queuedInvigilators.length} in batch
                </Badge>
              )}
            </div>
          </SheetHeader>
          <div className="grid gap-4 py-4">
            <div>
              <Label htmlFor="inv-name" className="text-xs font-semibold">
                Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="inv-name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !editingInvigilator) {
                    e.preventDefault();
                    queueCurrentInvigilator();
                  }
                }}
                placeholder="e.g. Dr. Robert Miller"
                autoFocus
              />
              {Boolean(
                !editingInvigilator &&
                formData.name?.trim() && (
                  invigilators.some(i => i.name.trim().toLowerCase() === formData.name?.trim().toLowerCase()) ||
                  queuedInvigilators.some(i => i.name.trim().toLowerCase() === formData.name?.trim().toLowerCase())
                )
              ) && (
                <p className="text-xs text-destructive mt-1 font-medium">An invigilator with this name already exists.</p>
              )}
            </div>

            <div>
              <Label htmlFor="inv-desig" className="text-xs font-semibold">
                Designation <span className="text-muted-foreground font-normal">(Optional)</span>
              </Label>
              <Input
                id="inv-desig"
                value={formData.designation}
                onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !editingInvigilator) {
                    e.preventDefault();
                    queueCurrentInvigilator();
                  }
                }}
                placeholder="e.g. Assistant Professor, Lecturer"
              />
            </div>

            <div>
              <Label htmlFor="inv-email" className="text-xs font-semibold">
                Email <span className="text-muted-foreground font-normal">(Optional)</span>
              </Label>
              <Input
                id="inv-email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !editingInvigilator) {
                    e.preventDefault();
                    queueCurrentInvigilator();
                  }
                }}
                placeholder="e.g. robert@college.edu"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border bg-muted/20 p-3">
              <div className="space-y-0.5">
                <Label htmlFor="inv-active" className="text-xs font-semibold">
                  Available for Duty
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Inactive staff will be excluded from auto-assignment
                </p>
              </div>
              <Switch
                id="inv-active"
                checked={formData.active}
                onCheckedChange={(checked) => setFormData({ ...formData, active: checked })}
              />
            </div>

            {!editingInvigilator && queuedInvigilators.length > 0 && (
              <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white text-[11px] font-bold">
                      {queuedInvigilators.length}
                    </span>
                    Staged for Import
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 text-[11px] text-muted-foreground hover:text-destructive px-1.5"
                    onClick={() => setQueuedInvigilators([])}
                  >
                    Clear List
                  </Button>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                  {queuedInvigilators.map((qInv, idx) => (
                    <div
                      key={qInv.id}
                      className="flex items-center justify-between text-xs bg-background border rounded-md px-2.5 py-1.5 shadow-2xs hover:border-border/80 transition-colors"
                    >
                      <div className="min-w-0 flex-1 flex items-center gap-2">
                        <span className="text-muted-foreground font-mono text-[11px]">#{idx + 1}</span>
                        <span className="font-semibold truncate max-w-[120px]">{qInv.name}</span>
                        {qInv.designation && (
                          <Badge variant="outline" className="text-[10px] h-4 px-1 py-0">
                            {qInv.designation}
                          </Badge>
                        )}
                        {qInv.email && (
                          <span className="text-muted-foreground text-[11px] truncate max-w-[100px] hidden sm:inline">
                            {qInv.email}
                          </span>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-destructive shrink-0 ml-1"
                        onClick={() => removeQueuedInvigilator(qInv.id)}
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
              {!editingInvigilator && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full border-emerald-600/30 hover:bg-emerald-600/5 text-foreground font-medium"
                  onClick={queueCurrentInvigilator}
                >
                  <Plus className="h-4 w-4 mr-1.5 text-emerald-600" /> Add Another Invigilator
                </Button>
              )}
              <Button
                type="button"
                className="w-full font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={() => handleSaveInvigilator()}
              >
                {editingInvigilator ? (
                  "Save Changes"
                ) : queuedInvigilators.length > 0 ? (
                  formData.name?.trim() ? (
                    `Add All (${queuedInvigilators.length + 1} Invigilators)`
                  ) : (
                    `Add ${queuedInvigilators.length} ${queuedInvigilators.length === 1 ? "Invigilator" : "Invigilators"}`
                  )
                ) : (
                  "Add Invigilator"
                )}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Delete Confirmation Alert */}
      <AlertDialog open={Boolean(deletingId)} onOpenChange={(open) => !open && setDeletingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Invigilator?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove this invigilator and automatically unassign them from any exam halls. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deletingId) {
                  deleteInvigilator(deletingId);
                  setSelectedIds((prev) => prev.filter((id) => id !== deletingId));
                  toast.success("Invigilator removed");
                  setDeletingId(null);
                }
              }}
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
            <AlertDialogTitle>
              Delete {selectedIds.length} {selectedIds.length === 1 ? "Invigilator" : "Invigilators"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The selected invigilators will also be unassigned from any exam halls.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 font-semibold"
            >
              Delete {selectedIds.length} {selectedIds.length === 1 ? "Invigilator" : "Invigilators"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={isPortalOpen} onOpenChange={setIsPortalOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-emerald-600" />Invigilator Duty Portal</DialogTitle>
          </DialogHeader>
          <div className="space-y-5 py-2">
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div><Label>Enable duty portal</Label><p className="text-xs text-muted-foreground">All invigilators use the institution's shared 6-digit PIN.</p></div>
              <Switch checked={portalEnabled} onCheckedChange={setPortalEnabled} />
            </div>
            <div className="space-y-2">
              <Label>Institution link</Label>
              <div className="flex gap-2"><div className="flex min-h-10 flex-1 items-center rounded-md border bg-muted/50 px-3 text-sm text-muted-foreground"><span className="truncate">{window.location.origin}/duty/{portalSlug}</span></div><Button type="button" variant="outline" size="icon" onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/duty/${portalSlug}`); toast.success("Portal link copied"); }}><Copy className="h-4 w-4" /></Button></div>
              <p className="text-xs text-muted-foreground">This link is generated from the institution name and cannot be changed.</p>
            </div>
            <div className="space-y-2"><Label htmlFor="institution-duty-pin">Institution PIN</Label><p className={`text-xs ${pinConfigured ? "text-emerald-600" : "text-amber-600"}`}>{pinConfigured ? "A shared PIN is configured. Enter a new one only to reset it." : "A shared 6-digit PIN is required before enabling the portal."}</p><Input id="institution-duty-pin" inputMode="numeric" maxLength={6} value={institutionPin} onChange={(event) => setInstitutionPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder={pinConfigured ? "Enter new PIN to reset" : "Enter 6-digit PIN"} className="max-w-xs text-center text-lg tracking-[0.4em]" /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setIsPortalOpen(false)}>Cancel</Button><Button onClick={savePortal} disabled={portalSaving} className="bg-emerald-600 hover:bg-emerald-700">{portalSaving ? "Saving…" : "Save portal"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CSV Import Preview Modal */}
      <Dialog open={Boolean(importPreview)} onOpenChange={(open) => !open && setImportPreview(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Import Invigilators ({importPreview?.length || 0} found)</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2 px-3 bg-muted/40 border rounded-md text-xs text-muted-foreground my-1">
            {/* <span>
              Found <strong>{importPreview?.length || 0}</strong> invigilators. Please review the data below.
            </span> */}
            <div className="flex items-center gap-1.5 text-xs shrink-0">
              <span>Not matching your data?</span>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0 text-emerald-600 dark:text-emerald-400 underline text-xs font-semibold inline-flex items-center gap-1"
                onClick={downloadTemplate}
              >
                <Download className="h-3 w-3" /> Download sample data
              </Button>
            </div>
          </div>
          <div className="max-h-80 overflow-y-auto border rounded-md">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted text-muted-foreground font-semibold border-b">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">Designation (Optional)</th>
                  <th className="p-2">Email</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {importPreview?.map((p, idx) => (
                  <tr key={idx}>
                    <td className="p-2 font-medium">{p.name}</td>
                    <td className="p-2">{p.designation || "-"}</td>
                    <td className="p-2">{p.email || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportPreview(null)}>
              Cancel
            </Button>
            <Button onClick={commitImport} className="bg-emerald-600 hover:bg-emerald-700 text-white">
              Confirm & Import ({importPreview?.length || 0})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
