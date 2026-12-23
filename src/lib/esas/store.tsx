import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { apiFetch } from "@/lib/neon";
import { useAuth } from "@/components/AuthProvider";
import { toast } from "sonner";
import { openUpgradePlan } from "@/components/UpgradePlanDialog";
import type { Exam, Hall, Settings, Student, Invigilator, ExaminationPeriod, TimetableEntry } from "./types";

export type { Settings, Invigilator, ExaminationPeriod, TimetableEntry };
export interface State {
  students: Student[]; halls: Hall[]; exams: Exam[]; invigilators: Invigilator[];
  examinationPeriods: ExaminationPeriod[]; settings: Settings;
}
interface Ctx extends State {
  loading: boolean;
  setStudents: (v: Student[]) => void; setHalls: (v: Hall[]) => void; addHall: (v: Hall) => void;
  addHalls: (v: Hall[]) => void; updateHall: (v: Hall) => void; deleteHall: (id: string) => void;
  setExams: (v: Exam[]) => void; deleteExam: (id: string) => void; upsertExam: (v: Exam) => void;
  upsertBulkExamsAndPeriod: (v: Exam[], p?: ExaminationPeriod) => void;
  setInvigilators: (v: Invigilator[]) => void; addInvigilator: (v: Invigilator) => void;
  updateInvigilator: (v: Invigilator) => void; deleteInvigilator: (id: string) => void;
  assignInvigilatorsToHall: (examId: string, hallId: string, ids: string[]) => void;
  setExaminationPeriods: (v: ExaminationPeriod[]) => void; upsertExaminationPeriod: (v: ExaminationPeriod) => void;
  deleteExaminationPeriod: (id: string) => void; updateTimetableEntry: (periodId: string, v: TimetableEntry) => void;
  updateSettings: (v: Settings) => void; setClassColor: (n: string, c: string | null) => void;
  setClassColors: (v: Record<string, string>) => void; reset: () => void;
}

const DEFAULT_STATE: State = { students: [], halls: [], exams: [], invigilators: [], examinationPeriods: [], settings: { seatCodeFormat: "H{hall}-S{seat}", classColors: {} } };
const STORAGE_KEY = "esas_app_state";
const EsasCtx = createContext<Ctx | null>(null);

// Class labels are identifiers: ignore accidental spaces so "10 A" and "10A"
// behave as the same class everywhere in filters, allocation, and reports.
const normalizeClassNumber = (value: unknown): string =>
  String(value ?? "").trim().toUpperCase().replace(/\s+/g, "");
const normalizeClassNumbers = (values: unknown): string[] =>
  Array.isArray(values)
    ? Array.from(new Set(values.map(normalizeClassNumber).filter(Boolean)))
    : [];
const normalizeClassSubjects = (value: unknown): Record<string, string> | undefined => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  return Object.fromEntries(
    Object.entries(value as Record<string, string>)
      .map(([classNumber, subject]) => [normalizeClassNumber(classNumber), subject])
      .filter(([classNumber]) => Boolean(classNumber))
  );
};

const normalizeHall = (h: any): Hall => {
  const blocks = Array.isArray(h.blocks) && h.blocks.length ? h.blocks.map((b: any, i: number) => ({ id: String(b.id || `block_${i + 1}`), name: String(b.name || `Block ${i + 1}`), rows: Math.max(1, +b.rows || 1), cols: Math.max(1, +b.cols || 1) })) : undefined;
  return { ...h, id: String(h.id), name: String(h.name || ""), rows: blocks ? Math.max(...blocks.map((b: any) => b.rows)) : Math.max(1, +h.rows || 1), cols: blocks ? blocks.reduce((n: number, b: any) => n + b.cols, 0) : Math.max(1, +h.cols || 1), reserved: Array.isArray(h.reserved) ? h.reserved : [], priorityClass: h.priorityClass ? normalizeClassNumber(h.priorityClass) : undefined, blocks };
};
const normalizeExam = (exam: any): Exam => ({
  ...exam,
  classNumbers: normalizeClassNumbers(exam.classNumbers),
  classSubjects: normalizeClassSubjects(exam.classSubjects),
});
const normalizePeriod = (period: any): ExaminationPeriod => ({
  ...period,
  classNumbers: normalizeClassNumbers(period.classNumbers),
  timetable: Array.isArray(period.timetable)
    ? period.timetable.map((entry: any) => ({
        ...entry,
        classNumbers: normalizeClassNumbers(entry.classNumbers),
        classSubjects: normalizeClassSubjects(entry.classSubjects),
      }))
    : [],
});
const normalizeState = (value: any): State => ({
  students: Array.isArray(value?.students) ? value.students.map((student: any) => ({ ...student, classNumber: normalizeClassNumber(student.classNumber) })) : [],
  halls: Array.isArray(value?.halls) ? value.halls.map(normalizeHall) : [],
  exams: Array.isArray(value?.exams) ? value.exams.map(normalizeExam) : [],
  invigilators: Array.isArray(value?.invigilators) ? value.invigilators : [],
  examinationPeriods: Array.isArray(value?.examinationPeriods) ? value.examinationPeriods.map(normalizePeriod) : [],
  settings: {
    ...(value?.settings || DEFAULT_STATE.settings),
    classColors: Object.fromEntries(
      Object.entries(value?.settings?.classColors || {}).map(([classNumber, color]) => [normalizeClassNumber(classNumber), color])
    ),
  },
});
const loadLocal = () => { try { return normalizeState(JSON.parse(localStorage.getItem(STORAGE_KEY) || "null")); } catch { return DEFAULT_STATE; } };

export function EsasProvider({ children }: { children: ReactNode }) {
  const { user, isExpired } = useAuth();
  const [state, setState] = useState<State>(loadLocal);
  const [loading, setLoading] = useState(true);
  const loadedUser = useRef<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!user) { loadedUser.current = null; setState(loadLocal()); setLoading(false); return; }
    setLoading(true);
    apiFetch("/state").then(({ state: remote }) => {
      const next = remote ? normalizeState(remote) : loadLocal();
      setState(next); localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); loadedUser.current = user.uid;
      if (!remote) apiFetch("/state", { method: "PUT", body: JSON.stringify({ state: next }) }).catch(console.error);
    }).catch((error) => { console.error("Failed to load Neon state", error); setState(loadLocal()); }).finally(() => setLoading(false));
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current); };
  }, [user?.uid]);

  const commit = (updater: (prev: State) => State) => setState((prev) => {
    const next = normalizeState(updater(prev)); localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    if (user && loadedUser.current === user.uid) {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => apiFetch("/state", { method: "PUT", body: JSON.stringify({ state: next }) }).catch((e) => toast.error(`Cloud save failed: ${e.message}`)), 300);
    }
    return next;
  });
  const allowed = () => { if (!isExpired) return true; toast.error("Your plan has expired. You are in view-only mode.", { action: { label: "Upgrade", onClick: () => openUpgradePlan() } }); return false; };
  const upsert = <T extends { id: any }>(items: T[], item: T) => items.some((x) => String(x.id) === String(item.id)) ? items.map((x) => String(x.id) === String(item.id) ? item : x) : [...items, item];

  const value = useMemo<Ctx>(() => ({ ...state, loading,
    setStudents: (students) => allowed() && commit((p) => ({ ...p, students })),
    setHalls: (halls) => allowed() && commit((p) => ({ ...p, halls: halls.map(normalizeHall) })),
    addHall: (hall) => allowed() && commit((p) => ({ ...p, halls: upsert(p.halls, normalizeHall(hall)) })),
    addHalls: (halls) => allowed() && commit((p) => ({ ...p, halls: halls.map(normalizeHall).reduce((a, h) => upsert(a, h), p.halls) })),
    updateHall: (hall) => allowed() && commit((p) => ({ ...p, halls: upsert(p.halls, normalizeHall(hall)) })),
    deleteHall: (id) => allowed() && commit((p) => ({ ...p, halls: p.halls.filter((x) => String(x.id) !== String(id)) })),
    setExams: (exams) => allowed() && commit((p) => ({ ...p, exams })),
    deleteExam: (id) => allowed() && commit((p) => ({ ...p, exams: p.exams.filter((x) => String(x.id) !== String(id)) })),
    upsertExam: (exam) => allowed() && commit((p) => ({ ...p, exams: upsert(p.exams, exam) })),
    upsertBulkExamsAndPeriod: (exams, period) => allowed() && commit((p) => ({ ...p, exams: exams.reduce((a, e) => upsert(a, e), p.exams), examinationPeriods: period ? upsert(p.examinationPeriods, period) : p.examinationPeriods })),
    setInvigilators: (invigilators) => allowed() && commit((p) => ({ ...p, invigilators })),
    addInvigilator: (v) => allowed() && commit((p) => ({ ...p, invigilators: upsert(p.invigilators, v) })),
    updateInvigilator: (v) => allowed() && commit((p) => ({ ...p, invigilators: upsert(p.invigilators, v) })),
    deleteInvigilator: (id) => allowed() && commit((p) => ({ ...p, invigilators: p.invigilators.filter((x) => String(x.id) !== String(id)), exams: p.exams.map((e) => ({ ...e, invigilatorAssignments: Object.fromEntries(Object.entries(e.invigilatorAssignments || {}).map(([h, ids]) => [h, ids.filter((v) => String(v) !== String(id))])) })) })),
    assignInvigilatorsToHall: (examId, hallId, ids) => allowed() && commit((p) => ({ ...p, exams: p.exams.map((e) => String(e.id) !== String(examId) ? e : { ...e, invigilatorAssignments: { ...(e.invigilatorAssignments || {}), [hallId]: ids } }) })),
    setExaminationPeriods: (examinationPeriods) => allowed() && commit((p) => ({ ...p, examinationPeriods })),
    upsertExaminationPeriod: (v) => allowed() && commit((p) => ({ ...p, examinationPeriods: upsert(p.examinationPeriods, v) })),
    deleteExaminationPeriod: (id) => allowed() && commit((p) => ({ ...p, examinationPeriods: p.examinationPeriods.filter((x) => String(x.id) !== String(id)) })),
    updateTimetableEntry: (periodId, entry) => allowed() && commit((p) => ({ ...p, examinationPeriods: p.examinationPeriods.map((x) => String(x.id) !== String(periodId) ? x : { ...x, timetable: x.timetable.map((t) => t.id === entry.id ? entry : t), updatedAt: Date.now() }) })),
    updateSettings: (settings) => allowed() && commit((p) => ({ ...p, settings })),
    setClassColor: (name, color) => allowed() && commit((p) => { const classColors = { ...(p.settings.classColors || {}) }; if (color) classColors[name] = color; else delete classColors[name]; return { ...p, settings: { ...p.settings, classColors } }; }),
    setClassColors: (classColors) => allowed() && commit((p) => ({ ...p, settings: { ...p.settings, classColors } })),
    reset: () => commit(() => DEFAULT_STATE),
  }), [state, loading, user?.uid, isExpired]);
  return <EsasCtx.Provider value={value}>{children}</EsasCtx.Provider>;
}

export function useEsas(): Ctx { const value = useContext(EsasCtx); if (!value) throw new Error("useEsas outside provider"); return value; }
