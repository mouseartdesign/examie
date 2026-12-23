import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarDays,
  Check,
  ClipboardList,
  Grid2X2,
  LayoutDashboard,
  Menu,
  Headset,
  Printer,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  X,
} from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { WHATSAPP_PLAN_REQUEST_URL } from "@/lib/utils";

const features = [
  {
    icon: Users,
    number: "01",
    title: "Students, sorted.",
    description: "Bring your student records together and import your lists in a few simple steps.",
    color: "bg-[#e4f5f0]",
    visual: "students",
  },
  {
    icon: Grid2X2,
    number: "02",
    title: "Seating, arranged.",
    description: "Set your halls and seating rules, then generate an arrangement ready to review.",
    color: "bg-[#dceef9]",
    visual: "seats",
  },
  {
    icon: Printer,
    number: "03",
    title: "Everything, ready.",
    description:
      "Turn your plan into the seat labels, hall charts and reports you need on the day.",
    color: "bg-[#e9edf0]",
    visual: "reports",
  },
];

function ProductPreview() {
  const cells = Array.from({ length: 40 });
  return (
    <div className="relative mx-auto w-full max-w-[980px] px-2 sm:px-8">
      <div
        aria-hidden="true"
        className="absolute inset-x-[3%] top-12 h-[80%] -rotate-[5deg] rounded-[26px] border-[7px] border-[#071820] bg-white shadow-xl sm:inset-x-[9%]"
      />
      <div className="relative overflow-hidden rounded-t-[24px] border-x-[6px] border-t-[6px] border-[#071820] bg-white shadow-[0_20px_70px_rgba(7,24,32,0.22)] sm:rounded-t-[32px] sm:border-x-[9px] sm:border-t-[9px]">
        <div className="flex h-8 items-center gap-1 border-b border-slate-100 px-3 sm:h-10">
          <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
          <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
          <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
          <span className="mx-auto rounded-md bg-slate-50 px-8 py-1 text-[7px] text-slate-400 sm:text-[9px]">
            examie · dashboard
          </span>
        </div>
        <div className="grid min-h-[220px] grid-cols-[72px_1fr] text-left sm:min-h-[380px] sm:grid-cols-[170px_1fr]">
          <div className="border-r border-slate-100 bg-white p-2 sm:p-5">
            <div className="mb-5 flex items-center gap-1.5">
              <img src="/examie-logo.png" alt="" className="h-5 w-5" />
              <span className="hidden text-xs font-bold text-navy sm:inline">Examie</span>
            </div>
            {(
              [
                [LayoutDashboard, "Dashboard"],
                [Users, "Students"],
                [Building2, "Exam halls"],
                [CalendarDays, "Examinations"],
                [Printer, "Seat stickers"],
              ] as const
            ).map(([Icon, label], i) => (
              <div
                key={label}
                className={`mb-1 flex h-7 items-center gap-2 rounded-md px-2 text-[7px] sm:h-9 sm:text-[10px] ${i === 0 ? "bg-[#e7f5f3] font-semibold text-[#008d6b]" : "text-slate-400"}`}
              >
                <Icon className="h-3 w-3 shrink-0" />
                <span className="truncate">{label}</span>
              </div>
            ))}
          </div>
          <div className="bg-[#f7fafb] p-3 sm:p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[7px] uppercase tracking-wider text-slate-400 sm:text-[9px]">
                  Examination overview
                </p>
                <p className="mt-1 text-sm font-semibold text-navy sm:text-xl">Good morning!</p>
                <p className="mt-1 hidden text-[10px] text-slate-400 sm:block">
                  Your examination workspace, all in one place.
                </p>
              </div>
              <span className="rounded-full bg-[#0878d1] px-2 py-1.5 text-[7px] font-semibold text-white sm:px-3 sm:text-[9px]">
                + New examination
              </span>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 sm:mt-6 sm:gap-3">
              {[
                ["Students", "240"],
                ["Exam halls", "08"],
                ["Sessions", "12"],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-lg border border-slate-100 bg-white p-2 sm:rounded-xl sm:p-3"
                >
                  <div className="text-[7px] text-slate-400 sm:text-[9px]">{label}</div>
                  <div className="mt-1 text-sm font-semibold text-navy sm:text-lg">{value}</div>
                </div>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-[1fr_0.55fr] gap-2 sm:mt-3 sm:gap-3">
              <div className="rounded-xl border border-slate-100 bg-white p-2 sm:p-4">
                <div className="flex justify-between text-[8px] font-semibold text-navy sm:text-[10px]">
                  <span>Seating preview</span>
                  <span className="text-emerald">Hall A</span>
                </div>
                <div className="mt-3 grid grid-cols-8 gap-1 sm:gap-1.5">
                  {cells.map((_, i) => (
                    <div
                      key={i}
                      className={`aspect-square rounded-[3px] sm:rounded-md ${i % 5 === 0 ? "bg-[#c9eee5]" : i % 3 === 0 ? "bg-[#cde7f7]" : "bg-[#eaf0f2]"}`}
                    />
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-slate-100 bg-white p-2 sm:p-4">
                <div className="text-[8px] font-semibold text-navy sm:text-[10px]">
                  Exam sessions
                </div>
                {["Morning session", "Afternoon session", "Hall allocation"].map((item, i) => (
                  <div key={item} className="mt-3 flex items-center gap-1.5 sm:mt-5">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${i === 0 ? "bg-emerald" : "bg-sky/50"}`}
                    />
                    <span className="truncate text-[7px] text-slate-500 sm:text-[9px]">{item}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FeatureVisual({ type }: { type: string }) {
  if (type === "students")
    return (
      <div className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
        {["Student records", "Class & division", "Import list"].map((s, i) => (
          <div key={s} className="flex items-center gap-3 rounded-lg bg-[#f5f8f8] p-2">
            <span
              className={`grid h-7 w-7 place-items-center rounded-full text-[10px] font-bold ${i === 0 ? "bg-emerald/20 text-[#008e69]" : "bg-sky/10 text-sky"}`}
            >
              {["A", "B", "+"][i]}
            </span>
            <span className="text-[10px] font-medium text-navy">{s}</span>
            <Check className="ml-auto h-3 w-3 text-emerald" />
          </div>
        ))}
      </div>
    );
  if (type === "seats")
    return (
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="mb-3 flex justify-between text-[10px] font-semibold text-navy">
          <span>Hall A</span>
          <span className="text-[#008e69]">Ready</span>
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          {Array.from({ length: 24 }, (_, i) => (
            <div
              key={i}
              className={`aspect-square rounded-md ${i % 4 === 0 ? "bg-[#99dfc9]" : i % 3 === 0 ? "bg-[#b9def4]" : "bg-[#edf3f3]"}`}
            />
          ))}
        </div>
      </div>
    );
  return (
    <div className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
      {["Hall seating chart", "Attendance sheet", "Seat stickers"].map((s, i) => (
        <div key={s} className="flex items-center gap-3 rounded-lg bg-[#f6f8f9] p-2.5">
          <ClipboardList className={`h-4 w-4 ${i === 0 ? "text-emerald" : "text-sky"}`} />
          <span className="text-[10px] font-medium text-navy">{s}</span>
          <ArrowDown className="ml-auto h-3 w-3 text-slate-400" />
        </div>
      ))}
    </div>
  );
}

export default function Landing() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("top");
  const [showHelp, setShowHelp] = useState(false);
  const [showHelpMessage, setShowHelpMessage] = useState(true);
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    const timer = window.setTimeout(() => setShowHelp(true), 5000);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    const updateActiveSection = () => {
      const sections = ["how", "features", "pricing", "faq"];
      let current = "top";
      for (const section of sections) {
        const element = document.getElementById(section);
        if (element && element.getBoundingClientRect().top <= 140) current = section;
      }
      setActiveSection(current);
    };
    updateActiveSection();
    window.addEventListener("scroll", updateActiveSection, { passive: true });
    window.addEventListener("resize", updateActiveSection);
    return () => {
      window.removeEventListener("scroll", updateActiveSection);
      window.removeEventListener("resize", updateActiveSection);
    };
  }, []);
  return (
    <div id="top" className="min-h-screen bg-white text-navy">
      <section className="relative overflow-hidden bg-[#eff8f8] pt-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_75%,rgba(8,120,209,0.25),transparent_48%),radial-gradient(ellipse_at_10%_10%,rgba(0,217,149,0.13),transparent_43%),linear-gradient(180deg,#eff9f9_0%,#edf8fb_58%,#d9edf7_100%)]"
        />
        <header className="pointer-events-none fixed inset-x-0 top-0 z-50 flex h-20 items-center justify-between gap-4 px-5 sm:px-8 lg:px-[max(2rem,calc((100vw-80rem)/2))]">
          <a href="#top" className="pointer-events-auto flex items-center gap-2 rounded-full bg-white/85 py-1.5 pl-2 pr-4 shadow-sm backdrop-blur-md">
            <img src="/examie-logo.png" alt="" className="h-9 w-9 object-contain" />
            <span className="text-lg font-semibold tracking-tight">
              Examie<span className="text-emerald">.</span>
            </span>
          </a>
          <nav
            aria-label="Main navigation"
            className="pointer-events-auto hidden items-center gap-1 rounded-full bg-white/85 p-1 text-sm shadow-sm backdrop-blur-md md:flex"
          >
            {[["Home", "top"], ["Features", "features"], ["How it works", "how"], ["Pricing", "pricing"], ["FAQ", "faq"]].map(([label, id]) => (
              <a key={id} href={`#${id}`} aria-current={activeSection === id ? "location" : undefined} className={`rounded-full px-4 py-2.5 transition-colors ${activeSection === id ? "bg-white font-medium text-navy shadow-sm" : "text-slate-600 hover:text-navy"}`}>
                {label}
              </a>
            ))}
          </nav>
          <div className="pointer-events-auto hidden items-center gap-2 md:flex">
            <Link to="/login" className="rounded-full bg-white/85 px-5 py-2.5 text-sm font-medium shadow-sm backdrop-blur-md">
              Log in
            </Link>
            <Link
              to="/signup"
              className="rounded-full bg-[#0878d1] px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-sky/20 transition hover:bg-[#0665b1]"
            >
              Get started
            </Link>
          </div>
          <button
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
            className="pointer-events-auto grid h-10 w-10 place-items-center rounded-full bg-white/85 shadow-sm backdrop-blur-md md:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </header>
        {menuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="fixed inset-x-5 top-[72px] z-50 flex flex-col gap-1 rounded-2xl border border-slate-100 bg-white p-3 shadow-xl md:hidden"
          >
            {[
              ["Features", "#features"],
              ["How it works", "#how"],
              ["Pricing", "#pricing"],
              ["FAQ", "#faq"],
            ].map(([label, href]) => (
              <a
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm hover:bg-slate-50"
              >
                {label}
              </a>
            ))}
            <Link to="/login" className="px-3 py-2.5 text-sm">
              Log in
            </Link>
            <Link
              to="/signup"
              className="rounded-full bg-sky px-4 py-2.5 text-center text-sm font-semibold text-white"
            >
              Get started
            </Link>
          </nav>
        )}
        <div className="relative mx-auto max-w-5xl px-5 pt-14 text-center sm:pt-20">
          {/* <span className="inline-flex items-center gap-2 rounded-full border border-[#b5dfd7] bg-white/60 px-3 py-1.5 text-[11px] font-medium text-[#007b5f]">
            <Sparkles className="h-3 w-3" /> Exam seat allocation, made simpler
          </span> */}
          <h1 className="mx-auto mt-6 max-w-3xl text-[2.75rem] font-semibold leading-[1.05] tracking-[-0.045em] sm:text-6xl lg:text-[4.5rem]">
            Make your next seating arrangement easier.
          </h1>
          <p className="mx-auto mt-5 max-w-lg text-sm leading-7 text-slate-600 sm:text-base">
            Automatically allocate students to exam halls and seats. Set your rules, review the
            arrangement, and get your seating charts ready to print.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-2.5">
            <Link
              to="/signup"
              className="inline-flex items-center gap-2 rounded-full bg-[#0878d1] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-sky/20 transition hover:-translate-y-0.5 hover:bg-[#0665b1]"
            >
              Get started free <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="https://wa.me/918593826375"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-navy px-6 py-3 text-sm font-semibold text-white transition hover:bg-navy-soft"
            >
              Talk to us
            </a>
          </div>
        </div>
        <div className="relative mt-16 sm:mt-20">
          <ProductPreview />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-white to-transparent sm:h-32" />
        </div>
      </section>

      <section id="how" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-20 sm:px-8 sm:py-28">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#008e70]">
              Why Examie
            </p>
            <h2 className="mt-5 max-w-xl text-3xl font-semibold leading-[1.1] tracking-[-0.035em] sm:text-5xl">
              Seat allocation shouldn't take hours.
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-7 text-slate-500 sm:text-base">
              Bring your students and halls together, choose your seating rules, and generate an
              arrangement you can review before exam day.
            </p>
          </div>
          <a
            href="#features"
            className="inline-flex w-fit items-center gap-2 rounded-full border border-slate-200 px-5 py-2.5 text-sm font-medium transition hover:bg-slate-50"
          >
            Explore features <ArrowRight className="h-4 w-4" />
          </a>
        </div>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {features.map(({ icon: Icon, number, title, description, color, visual }) => (
            <article key={title} className={`overflow-hidden rounded-[24px] ${color} p-6 sm:p-7`}>
              <div className="flex items-center justify-between">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-[#0878d1] text-white">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="text-xs font-medium text-slate-500">{number} / 03</span>
              </div>
              <h3 className="mt-6 text-xl font-semibold">{title}</h3>
              <p className="mt-2 min-h-[66px] text-sm leading-6 text-slate-600">{description}</p>
              <div className="mt-7">
                <FeatureVisual type={visual} />
              </div>
            </article>
          ))}
        </div>
      </section>

      <section id="features" className="scroll-mt-20 bg-[#f3f6f6] px-5 py-20 sm:px-8 sm:py-28">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#008e70]">
              Made for exam teams
            </p>
            <h2 className="mt-5 text-3xl font-semibold leading-[1.1] tracking-[-0.035em] sm:text-5xl">
              Everything you need to allocate seats.
            </h2>
            <p className="mx-auto mt-5 max-w-lg text-sm leading-7 text-slate-500 sm:text-base">
              Set up halls, manage students, generate seating and prepare the documents your exam
              team needs.
            </p>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {[
              {
                icon: Upload,
                title: "Bring your data",
                text: "Add students and invigilators, or import your records to get started.",
              },
              {
                icon: Building2,
                title: "Set up your halls",
                text: "Configure seating layouts, aisles and unavailable seats for each hall.",
              },
              {
                icon: ShieldCheck,
                title: "Plan with your rules",
                text: "Choose seating preferences, review arrangements and prepare reports.",
              },
            ].map(({ icon: Icon, title, text }, i) => (
              <article key={title} className="rounded-[24px] bg-white p-5 sm:p-6">
                <div className="flex h-40 items-center justify-center rounded-2xl bg-[#f3f8f8]">
                  <div className="relative grid h-20 w-20 place-items-center rounded-[24px] border border-[#cfe7e3] bg-white shadow-[0_12px_30px_rgba(7,24,32,0.08)]">
                    <Icon className="h-8 w-8 text-[#0878d1]" />
                    <span className="absolute -right-3 -top-3 grid h-8 w-8 place-items-center rounded-full bg-emerald text-navy">
                      <Check className="h-4 w-4" />
                    </span>
                  </div>
                </div>
                <h3 className="mt-6 text-lg font-semibold">{title}</h3>
                <p className="mt-2 min-h-12 text-sm leading-6 text-slate-500">{text}</p>
                <Link
                  to="/signup"
                  className="mt-5 inline-flex items-center gap-2 rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold transition hover:border-sky hover:text-sky"
                >
                  Get started <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="mx-auto max-w-5xl scroll-mt-20 px-5 py-20 sm:px-8 sm:py-28">
        <div className="text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#008e70]">
            Simple pricing
          </p>
          <h2 className="mt-5 text-3xl font-semibold tracking-[-0.035em] sm:text-5xl">
            Choose your plan.
          </h2>
          <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-slate-500">
            Start with the essentials, or give your institution more room to plan.
          </p>
        </div>
        <div className="mx-auto mt-12 grid max-w-3xl gap-4 md:grid-cols-2">
          <article className="rounded-[24px] border border-slate-200 bg-[#f8fafa] p-7 sm:p-8">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-semibold">Free</p>
                <p className="mt-1 text-xs text-slate-500">For getting to know Examie.</p>
              </div>
              <span className="rounded-full bg-white p-2">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-8 text-4xl font-semibold">
              ₹0 <span className="text-sm font-normal text-slate-400">/ free</span>
            </p>
            <ul className="mt-6 space-y-3 text-sm text-slate-600">
              {[
                "Up to 30 students",
                "2 exam halls",
                "1 examination period",
                "Up to 3 exam sessions",
              ].map((f) => (
                <li key={f} className="flex gap-2">
                  <Check className="h-4 w-4 text-[#009772]" />
                  {f}
                </li>
              ))}
            </ul>
            <Link
              to="/signup"
              className="mt-8 flex h-11 items-center justify-center rounded-full border border-slate-200 bg-white text-sm font-semibold transition hover:border-sky"
            >
              Get started free
            </Link>
          </article>
          <article className="rounded-[24px] border border-[#c7e8e1] bg-[#eef9f6] p-7 sm:p-8">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-semibold">Premium</p>
                <p className="mt-1 text-xs text-slate-500">
                  For institutions running frequent exams.
                </p>
              </div>
              <span className="rounded-full bg-emerald/20 px-3 py-1.5 text-[10px] font-semibold text-[#007c5c]">
                Full access
              </span>
            </div>
            <p className="mt-8 text-4xl font-semibold">
              ₹299 <span className="text-sm font-normal text-slate-500">/ year</span>
            </p>
            <p className="mt-1 text-xs text-slate-400 line-through">₹999 / year</p>
            <ul className="mt-4 space-y-3 text-sm text-slate-600">
              {[
                "Unlimited students, halls and exams",
                "Unlimited invigilators",
                "Advanced seating rules",
                "Seat stickers and reports",
                "Priority support",
              ].map((f) => (
                <li key={f} className="flex gap-2">
                  <Check className="h-4 w-4 text-[#009772]" />
                  {f}
                </li>
              ))}
            </ul>
            <a
              href={WHATSAPP_PLAN_REQUEST_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-8 flex h-11 items-center justify-center gap-2 rounded-full bg-[#0878d1] text-sm font-semibold text-white transition hover:bg-[#0665b1]"
            >
              Get Premium <ArrowRight className="h-4 w-4" />
            </a>
          </article>
        </div>
      </section>

      <section id="faq" className="scroll-mt-20 bg-[#f3f6f6] px-5 py-20 sm:px-8 sm:py-28">
        <div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-[0.8fr_1.2fr] md:gap-20">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#008e70]">
              Good to know
            </p>
            <h2 className="mt-5 max-w-xs text-3xl font-semibold leading-[1.1] tracking-[-0.035em] sm:text-5xl">
              Frequently asked questions.
            </h2>
            <p className="mt-5 max-w-xs text-sm leading-6 text-slate-500">
              Still have a question? Our team is here to help.
            </p>
            <a
              href="https://wa.me/918593826375"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#0878d1] px-5 py-3 text-sm font-semibold text-white"
            >
              Contact us <ArrowUpRight className="h-4 w-4" />
            </a>
          </div>
          <Accordion type="single" collapsible className="space-y-2">
            {[
              {
                q: "Can I try Examie before upgrading?",
                a: "Yes. Create a free account to explore Examie and plan within the free plan limits.",
              },
              {
                q: "Can I import my student data?",
                a: "Yes. You can import student records using the CSV template available on the Students page.",
              },
              {
                q: "Can I customize hall layouts and seating rules?",
                a: "Yes. Configure hall layouts and unavailable seats, then choose seating rules for your examination.",
              },
              {
                q: "What can I print or export?",
                a: "Examie offers seating previews, hall charts, attendance sheets and seat stickers. Some exports require Premium.",
              },
              {
                q: "How do I upgrade to Premium?",
                a: "Choose Get Premium and contact our team on WhatsApp to complete your upgrade.",
              },
            ].map(({ q, a }, i) => (
              <AccordionItem
                key={q}
                value={`faq-${i}`}
                className="rounded-2xl border border-slate-200/70 bg-white px-5"
              >
                <AccordionTrigger className="py-5 text-left text-sm font-semibold hover:no-underline">
                  {q}
                </AccordionTrigger>
                <AccordionContent className="pb-5 text-sm leading-6 text-slate-500">
                  {a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      {/* <section className="relative overflow-hidden bg-[#dff2f3] px-5 py-20 sm:px-8">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_50%,rgba(8,120,209,0.2),transparent_50%),radial-gradient(ellipse_at_15%_20%,rgba(0,217,149,0.15),transparent_40%)]"
        />
        <div className="relative mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 sm:flex-row sm:items-center">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#008e70]">
              Ready when you are
            </p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
              Make your next seating arrangement easier.
            </h2>
            <p className="mt-3 text-sm text-slate-600">
              Get started with Examie and allocate exam seats in one place.
            </p>
          </div>
          <Link
            to="/signup"
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-navy px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-navy-soft"
          >
            Get started free <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section> */}
      <footer className="bg-white px-5 py-12 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-8 sm:flex-row">
          <div>
            <a href="#top" className="flex items-center gap-2">
              <img src="/examie-logo.png" alt="" className="h-8 w-8" />
              <span className="font-semibold">
                Examie<span className="text-emerald">.</span>
              </span>
            </a>
            <p className="mt-3 text-xs text-slate-500">A better way to allocate exam seats.</p>
          </div>
          <div className="flex flex-wrap gap-x-7 gap-y-3 text-sm text-slate-500">
            <a href="#features" className="hover:text-navy">
              Features
            </a>
            <a href="#pricing" className="hover:text-navy">
              Pricing
            </a>
            <a href="#faq" className="hover:text-navy">
              FAQ
            </a>
            <a
              href="https://wa.me/918593826375"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-navy"
            >
              Contact
            </a>
            <Link to="/login" className="hover:text-navy">
              Log in
            </Link>
          </div>
        </div>
        <div className="mx-auto mt-10 max-w-7xl border-t border-slate-100 pt-5 text-xs text-slate-400">
          © {new Date().getFullYear()} Examie. All rights reserved.
        </div>
      </footer>
      <div className="overflow-hidden px-2 pt-12 sm:px-4 sm:pt-20" aria-hidden="true">
        <div className="mx-auto flex max-w-[1600px] justify-center overflow-hidden leading-[0.8]">
          {"EXAMIE".split("").map((letter, index) => (
            <motion.span
              key={`${letter}-${index}`}
              initial={reducedMotion ? false : { opacity: 0, y: 70 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.8, delay: index * 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="bg-gradient-to-b from-[#0878d1] via-[#009e8e] to-[#ccece5] bg-clip-text text-[23vw] font-bold tracking-[-0.06em] text-transparent sm:text-[22vw] lg:text-[21vw]"
            >
              {letter}
            </motion.span>
          ))}
        </div>
      </div>
      {showHelp && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, scale: 0.75, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="fixed bottom-5 right-5 z-50 sm:bottom-6 sm:right-6"
        >
          {showHelpMessage && <div className="absolute bottom-[calc(100%+14px)] right-0 w-56 overflow-hidden rounded-2xl rounded-br-sm bg-white text-left text-navy shadow-[0_12px_35px_rgba(7,24,32,0.18)] ring-1 ring-black/5">
            <span className="flex items-center gap-2.5 bg-[#075e54] px-3.5 py-3 text-white">
              <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15"><Headset className="h-5 w-5" /><span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[#075e54] bg-[#25D366]" /></span>
              <span><span className="block text-xs font-semibold">Examie support</span><span className="mt-0.5 block text-[10px] text-white/75">Here to help</span></span>
              <button type="button" onClick={() => setShowHelpMessage(false)} aria-label="Close support message" className="ml-auto flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-white/80 hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><X className="h-4 w-4" /></button>
            </span>
            <a href="https://wa.me/918593826375" target="_blank" rel="noopener noreferrer" className="block bg-[#f1f7f4] px-3 py-3">
              <span className="block rounded-xl rounded-tl-sm bg-white px-3 py-2.5 text-xs leading-relaxed shadow-sm">Hi! Need help with Examie? <span className="mt-1 block font-semibold text-[#087f64]">Talk to us on WhatsApp →</span></span>
            </a>
          </div>}
          <a href="https://wa.me/918593826375" target="_blank" rel="noopener noreferrer" aria-label="Talk to us on WhatsApp" title="Talk to us on WhatsApp" className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[#075e54] text-white shadow-[0_8px_24px_rgba(7,94,84,0.3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] focus-visible:ring-offset-2">
          <Headset className="h-7 w-7" />
          <span aria-hidden="true" className="absolute right-0 top-0 h-3.5 w-3.5 rounded-full border-2 border-white bg-[#25D366]" />
          </a>
        </motion.div>
      )}
    </div>
  );
}
