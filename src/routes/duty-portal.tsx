import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Building2, CalendarDays, Clock3, DoorOpen, LogOut, ShieldCheck, UserCheck } from "lucide-react";
import { publicApiFetch } from "@/lib/neon";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { SignOutConfirmation } from "@/components/SignOutConfirmation";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type PortalInfo = { institutionName: string; invigilators: Array<{ id: string; name: string; designation?: string }> };
type Duty = { examId: string; hallId: string; examName: string; date: string; session: string; time: string; hallName: string; hasSeating: boolean };

// Some generated exam names already contain the session in parentheses. The
// duty card renders the session separately, so avoid showing it twice.
const displayExamName = (name: string, session: string) =>
  name.replace(new RegExp(`\\s*\\(${session.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}\\)$`, "i"), "");
const displaySeatLabel = (label: string) => label.replace(/^H[^-\s]+[-\s]*/i, "");
const classColor = (classNumber: string) => {
  const palette = ["#dbeafe", "#dcfce7", "#fef3c7", "#fce7f3", "#ede9fe", "#cffafe", "#ffedd5"];
  return palette[String(classNumber).split("").reduce((sum, char) => sum + char.charCodeAt(0), 0) % palette.length];
};
const compactStudentName = (name: string) => {
  const parts = name.trim().replace(/\s+/g, " ").split(" ");
  if (parts.length < 2) return parts[0] || "Student";
  return `${parts[0].slice(0, 2).toUpperCase()}. ${parts[1]}`;
};
type PortalData = {
  institutionName: string;
  invigilator: { name: string; designation?: string };
  duties: Duty[];
  upcoming: Duty | null;
  upcomingSeating: { seats: Array<{ seatLabel: string; row: number; col: number; reserved: boolean; student: null | { name: string; admissionNo?: string; registerNo?: string; classNumber: string } }> } | null;
};

const tokenKey = (slug: string) => `invigilator_duty_token_${slug}`;
const formatDate = (date: string) => new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${date}T00:00:00`));
const isCompletedDuty = (date: string) => date < new Date().toISOString().slice(0, 10);

export default function DutyPortalPage() {
  const { slug = "" } = useParams();
  const [portal, setPortal] = useState<PortalInfo | null>(null);
  const [data, setData] = useState<PortalData | null>(null);
  const [invigilatorId, setInvigilatorId] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [showSeating, setShowSeating] = useState(false);

  const loadSession = async (token: string) => {
    const result = await publicApiFetch("/public/duty-session", { headers: { Authorization: `Bearer ${token}` } });
    setData(result);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const info = await publicApiFetch(`/public/duty/${encodeURIComponent(slug)}`);
        if (!active) return;
        setPortal(info);
        const token = sessionStorage.getItem(tokenKey(slug));
        if (token) await loadSession(token).catch(() => sessionStorage.removeItem(tokenKey(slug)));
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Unable to open duty portal");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [slug]);

  const login = async () => {
    setError("");
    if (!invigilatorId || !/^\d{6}$/.test(pin)) return setError("Select your name and enter your 6-digit PIN.");
    setLoading(true);
    try {
      const result = await publicApiFetch(`/public/duty/${encodeURIComponent(slug)}/login`, { method: "POST", body: JSON.stringify({ invigilatorId, pin }) });
      sessionStorage.setItem(tokenKey(slug), result.token);
      await loadSession(result.token);
      setPin("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to sign in");
    } finally {
      setLoading(false);
    }
  };

  const groupedSeats = useMemo(() => {
    const rows = new Map<number, NonNullable<PortalData["upcomingSeating"]>["seats"]>();
    for (const seat of data?.upcomingSeating?.seats || []) rows.set(seat.row, [...(rows.get(seat.row) || []), seat]);
    return [...rows.entries()].sort(([a], [b]) => a - b);
  }, [data?.upcomingSeating]);

  const openSeating = () => setShowSeating(true);

  if (loading && !portal) return <div className="min-h-screen grid place-items-center bg-muted/30 text-muted-foreground">Loading duty portal…</div>;

  if (!data) return (
    <main className="min-h-screen bg-gradient-to-b from-emerald-50 to-background px-4 py-10 grid place-items-center">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 grid h-12 w-12 place-items-center rounded-full bg-emerald-100 text-emerald-700"><ShieldCheck /></div>
          <CardTitle>{portal?.institutionName || "Invigilator Duty Portal"}</CardTitle>
          <CardDescription>Select your name and enter your mandatory 6-digit PIN.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2"><Label>Your name</Label><Select value={invigilatorId} onValueChange={setInvigilatorId}><SelectTrigger><SelectValue placeholder="Select invigilator" /></SelectTrigger><SelectContent>{portal?.invigilators.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}{item.designation ? ` — ${item.designation}` : ""}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-2"><Label htmlFor="duty-pin">6-digit PIN</Label><Input id="duty-pin" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="••••••" className="text-center text-xl tracking-[0.5em]" onKeyDown={(event) => event.key === "Enter" && login()} /></div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button className="w-full bg-emerald-600 hover:bg-emerald-700" onClick={login} disabled={loading}>{loading ? "Signing in…" : "View my duties"}</Button>
        </CardContent>
      </Card>
    </main>
  );

  return (
    <main className="min-h-screen bg-muted/20">
      <header className="sticky top-0 z-40 border-b bg-card/95 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-card/80"><div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4"><div><p className="text-xs text-muted-foreground">{data.institutionName}</p><h1 className="font-semibold">{data.invigilator.name}</h1></div><SignOutConfirmation onConfirm={() => { sessionStorage.removeItem(tokenKey(slug)); setData(null); setShowSeating(false); }}><Button variant="ghost" size="sm"><LogOut className="mr-2 h-4 w-4" />Sign out</Button></SignOutConfirmation></div></header>
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        <section><h2 className="mb-3 text-lg font-semibold">Next duty</h2>{data.upcoming ? <Card className="border-emerald-200 bg-emerald-50/60"><CardContent className="grid gap-4 p-5 sm:grid-cols-3"><div className="flex gap-3"><CalendarDays className="text-emerald-700" /><div><p className="text-xs text-muted-foreground">Date</p><p className="font-semibold">{formatDate(data.upcoming.date)}</p></div></div><div className="flex gap-3"><Clock3 className="text-emerald-700" /><div><p className="text-xs text-muted-foreground">Session & time</p><p className="font-semibold">{data.upcoming.session}{data.upcoming.time ? ` · ${data.upcoming.time}` : ""}</p></div></div><div className="flex gap-3"><DoorOpen className="text-emerald-700" /><div><p className="text-xs text-muted-foreground">Hall</p><p className="font-semibold">{data.upcoming.hallName}</p></div></div><div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3 border-t pt-4"><div><p className="text-xs text-muted-foreground">Exam</p><p className="font-medium">{displayExamName(data.upcoming.examName, data.upcoming.session)}</p></div><Button disabled={!data.upcomingSeating} onClick={openSeating}>{data.upcomingSeating ? "View upcoming seating" : "Seating not generated"}</Button></div></CardContent></Card> : <Card><CardContent className="py-10 text-center text-muted-foreground">No upcoming duty assigned.</CardContent></Card>}</section>        <Dialog open={showSeating} onOpenChange={setShowSeating}>
          <DialogContent className="w-[calc(100vw-1rem)] max-w-none overflow-hidden p-0 landscape:w-[calc(100vw-1rem)] landscape:max-w-none sm:max-w-6xl">
            <DialogHeader className="border-b px-5 py-4 sm:px-6">
              <DialogTitle className="flex items-center gap-2"><Building2 className="h-5 w-5 text-primary" />{data.upcoming?.hallName} seating</DialogTitle>
              <DialogDescription>Read-only seating arrangement for {data.upcoming && displayExamName(data.upcoming.examName, data.upcoming.session)}.</DialogDescription>
            </DialogHeader>
            {data.upcomingSeating && <div className="max-h-[75vh] overflow-auto p-4 sm:p-6">
              <div className="mb-4 text-center text-xs font-medium uppercase tracking-widest text-muted-foreground">Front of hall</div>
              <div className="space-y-3 overflow-x-auto rounded-lg bg-muted/20 p-3 sm:p-4">
                {groupedSeats.map(([row, seats]) => <div key={row} className="flex min-w-max items-stretch gap-2"><span className="w-8 shrink-0 self-center text-[11px] text-muted-foreground">R{row + 1}</span>{seats.map((seat) => <div key={seat.seatLabel} className={`w-28 shrink-0 rounded-lg border border-white/70 p-2 text-[11px] sm:w-36 sm:text-xs ${seat.student ? "text-slate-800" : "bg-background/60 text-muted-foreground"}`} style={seat.student ? { backgroundColor: classColor(seat.student.classNumber) } : undefined}><p className="font-semibold">{displaySeatLabel(seat.seatLabel)}</p>{seat.student ? <><p className="truncate font-medium">{compactStudentName(seat.student.name)}</p><p className="text-muted-foreground">{seat.student.registerNo || seat.student.admissionNo} · {seat.student.classNumber}</p></> : <p>{seat.reserved ? "Reserved" : "Empty"}</p>}</div>)}</div>)}
              </div>
            </div>}
          </DialogContent>
        </Dialog>
        <section><h2 className="mb-3 text-lg font-semibold">All duties</h2><div className="space-y-2">{data.duties.length ? [...data.duties].sort((a, b) => Number(isCompletedDuty(a.date)) - Number(isCompletedDuty(b.date)) || a.date.localeCompare(b.date)).map((duty) => <Card key={`${duty.examId}-${duty.hallId}`}><CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-medium">{displayExamName(duty.examName, duty.session)}</p><p className="text-sm text-muted-foreground">{formatDate(duty.date)} · {duty.session}{duty.time ? ` at ${duty.time}` : ""}</p></div><div className="flex items-center gap-2"><Badge variant="outline"><Building2 className="mr-1 h-3 w-3" />{duty.hallName}</Badge>{isCompletedDuty(duty.date) && <Badge variant="secondary" className="text-muted-foreground">Completed</Badge>}</div></CardContent></Card>) : <p className="text-sm text-muted-foreground">No duties assigned.</p>}</div></section>
      </div>
    </main>
  );
}
