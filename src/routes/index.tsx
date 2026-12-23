import { Link } from "react-router-dom";
import {
  Users,
  GraduationCap,
  Building2,
  Armchair,
  CalendarClock,
  Wand2,
  UserCheck,
  CalendarRange,
  ArrowRight,
  Sparkles,
  ArrowUpRight,
  CheckCircle2,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useEsas } from "@/lib/esas/store";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle: string;
  icon: any;
  to: string;
  badge?: string;
  accentBg: string;
  accentColor: string;
  accentBorder: string;
}

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  to,
  badge,
  accentBg,
  accentColor,
  accentBorder,
}: StatCardProps) {
  return (
    <Link to={to} className="group block focus:outline-hidden">
      <Card className="h-full border border-border/70 bg-card hover:border-primary/30 hover:shadow-md transition-all duration-200">
        <CardContent className="p-5 flex flex-col justify-between h-full space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {title}
                </span>
                {badge && (
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                    {badge}
                  </span>
                )}
              </div>
              <div className="text-2xl font-bold tracking-tight text-foreground group-hover:text-primary transition-colors">
                {value}
              </div>
            </div>
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${accentBg} ${accentColor} ${accentBorder} group-hover:scale-105 transition-transform`}
            >
              <Icon className="h-5 w-5" />
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border/50">
            <span className="truncate">{subtitle}</span>
            <ArrowUpRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-primary shrink-0 ml-1" />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function Dashboard() {
  const { students, halls, exams, invigilators, examinationPeriods, loading } = useEsas();
  const { profile } = useAuth();

  if (loading) {
    return (
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        <Skeleton className="h-8 w-48 mb-4" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
        <Skeleton className="h-28 w-full mt-4" />
        <div className="grid gap-4 lg:grid-cols-2 mt-6">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  const uniqueClassesCount = new Set(
    students.filter((s) => s.active !== false).map((s) => s.classNumber)
  ).size;
  const totalSeats = halls.reduce((a, h) => a + h.rows * h.cols, 0);
  const activeStudents = students.filter((s) => s.active !== false).length;
  const availableSeats = totalSeats - activeStudents;
  const recent = [...exams].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
  const latestPeriod =
    examinationPeriods.length > 0 ? examinationPeriods[examinationPeriods.length - 1] : null;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {profile?.collegeName || "Dashboard"}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Overview of your seating operation and exam schedules.
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <Button asChild size="default" className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs">
            <Link to="/examination-periods">
              <CalendarRange className="mr-2 h-4 w-4" /> Examination Periods
            </Link>
          </Button>
          {/* <Button asChild variant="outline" size="default">
            <Link to="/generate">
              <Wand2 className="mr-2 h-4 w-4" /> One-Off Seating
            </Link>
          </Button> */}
        </div>
      </div>

      {/* Clean 4-Card Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <StatCard
          title="Exam Seasons"
          value={examinationPeriods.length}
          subtitle={
            latestPeriod
              ? `${latestPeriod.timetable?.length || 0} scheduled sessions`
              : `${exams.length} one-off exams`
          }
          icon={CalendarRange}
          to="/examination-periods"
          // badge="V2"
          accentBg="bg-emerald-500/10"
          accentColor="text-emerald-600"
          accentBorder="border-emerald-500/20"
        />

        <StatCard
          title="Active Students"
          value={activeStudents}
          subtitle={`Enrolled across ${uniqueClassesCount} classes`}
          icon={Users}
          to="/students"
          accentBg="bg-indigo-500/10"
          accentColor="text-indigo-600"
          accentBorder="border-indigo-500/20"
        />

        <StatCard
          title="Seating Capacity"
          value={`${totalSeats} Seats`}
          subtitle={`${halls.length} halls • ${Math.max(0, availableSeats)} free`}
          icon={Building2}
          to="/halls"
          accentBg="bg-sky-500/10"
          accentColor="text-sky-600"
          accentBorder="border-sky-500/20"
        />

        <StatCard
          title="Invigilators"
          value={invigilators.length}
          subtitle={`${invigilators.filter((i) => i.active !== false).length} active for duty`}
          icon={UserCheck}
          to="/invigilators"
          accentBg="bg-amber-500/10"
          accentColor="text-amber-600"
          accentBorder="border-amber-500/20"
        />
      </div>

      {/* Active Period Banner */}
      {latestPeriod && (
        <Card className="border border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 via-background to-background shadow-xs">
          <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                {/* <Badge variant="outline" className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px] font-semibold">
                  Active Exam Season
                </Badge> */}
                <h2 className="text-base font-bold text-foreground">{latestPeriod.name}</h2>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                   {latestPeriod.startDate} to {latestPeriod.endDate}
                </span>
                <span>•</span>
                <span>{latestPeriod.timetable?.length || 0} Scheduled Sessions</span>
                <span>•</span>
                <span className="text-emerald-700 font-medium flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3 inline" />
                  {latestPeriod.timetable?.filter((t) => t.status === "generated").length || 0} Generated
                </span>
              </div>
            </div>
            <Button asChild size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white shrink-0 shadow-xs">
              <Link to={`/examination/${latestPeriod.id}`}>
                Open Control Center <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Bottom Grid: Quick Start Guide & Recent Arrangements */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="border border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">Quick Start Guide</CardTitle>
            <CardDescription className="text-xs">Follow these steps to prepare your examinations.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="space-y-4 text-sm">
              <li className="flex gap-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs">
                  1
                </div>
                <div>
                  <div className="font-medium text-foreground">Add Students, Halls & Invigilators</div>
                  <div className="text-muted-foreground text-xs mt-0.5">
                    Import student rosters via CSV, configure room layouts, and add your teaching staff.
                  </div>
                </div>
              </li>
              <li className="flex gap-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs">
                  2
                </div>
                <div>
                  <div className="font-medium text-foreground">Create Examination Period</div>
                  <div className="text-muted-foreground text-xs mt-0.5">
                    Enter or import your multi-week exam timetable once.
                  </div>
                </div>
              </li>
              <li className="flex gap-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs">
                  3
                </div>
                <div>
                  <div className="font-medium text-foreground">1-Click Generate & Print</div>
                  <div className="text-muted-foreground text-xs mt-0.5">
                    Examie auto-picks rooms, enforces maximum class separation, and assigns invigilators with zero conflicts.
                  </div>
                </div>
              </li>
            </ol>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">Recent Arrangements</CardTitle>
            <CardDescription className="text-xs">Latest generated seating charts.</CardDescription>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground text-xs">
                No arrangements generated yet. Click 'Generate New Seating' or create an Examination Period to begin.
              </div>
            ) : (
              <ul className="divide-y text-sm">
                {recent.map((e) => (
                  <li key={e.id} className="flex items-center justify-between py-2.5">
                    <div className="min-w-0 pr-3">
                      <div className="font-medium text-foreground truncate text-sm">{e.name}</div>
                      <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                        <span>{e.date}</span>
                        {e.session && (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                            {e.session}
                          </Badge>
                        )}
                        <span>
                          {e.arrangement
                            ? `${e.arrangement.seats.filter((s) => s.studentId).length} seated`
                            : "not generated"}
                        </span>
                      </div>
                    </div>
                    {e.arrangement && (
                      <Button asChild variant="outline" size="sm" className="h-7 text-xs px-2.5 shrink-0">
                        <Link to={`/preview/${e.id}`}>View</Link>
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
