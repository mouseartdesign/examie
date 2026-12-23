import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, DoorOpen, GraduationCap, Printer, ShieldCheck, Sparkles, Users } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { WHATSAPP_PLAN_REQUEST_URL } from "@/lib/utils";

export const openUpgradePlan = () => window.dispatchEvent(new Event("examie:upgrade-plan"));

const features = [
  { icon: GraduationCap, title: "Unlimited students", detail: "Bring your whole institution together." },
  { icon: DoorOpen, title: "Unlimited halls and exams", detail: "Plan every session without free plan limits." },
  { icon: Users, title: "Unlimited invigilators", detail: "Organize your staff and assign duties." },
  { icon: Printer, title: "Stickers and reports", detail: "Prepare seat labels and examination reports." },
  { icon: Sparkles, title: "Advanced seating rules", detail: "Customize arrangements for your institution." },
  { icon: ShieldCheck, title: "Priority support", detail: "Get help when you need it." },
];

export function UpgradePlanDialog() {
  const [open, setOpen] = useState(false);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener("examie:upgrade-plan", show);
    return () => window.removeEventListener("examie:upgrade-plan", show);
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto rounded-2xl border-border p-0 sm:rounded-3xl">
        <DialogTitle className="sr-only">Examie Premium</DialogTitle>
        <DialogDescription className="sr-only">Explore Premium features and pricing.</DialogDescription>
        <div className="grid md:grid-cols-[1.05fr_0.95fr]">
          <div className="relative hidden min-h-[440px] flex-col overflow-hidden bg-sidebar p-6 text-sidebar-foreground sm:p-9 md:flex md:min-h-[620px]">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_48%,rgba(0,217,149,0.14),transparent_62%)]" />
            <div className="relative z-10">
              <span className="inline-flex items-center gap-2 text-[10px] font-semibold tracking-[0.2em] text-sidebar-primary"> EXAMIE PREMIUM</span>
              <p className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">Your exam, in place.</p>
              <p className="mt-2 text-sm text-sidebar-foreground/65">From student list to seating plan.</p>
            </div>
            <div className="relative my-4 flex flex-1 items-center justify-center" aria-hidden="true">
              <svg viewBox="0 0 400 340" className="w-full max-w-[420px] overflow-visible" fill="none">
                <defs>
                  <linearGradient id="hall-surface" x1="50" y1="40" x2="350" y2="300" gradientUnits="userSpaceOnUse"><stop stopColor="#173c48" /><stop offset="1" stopColor="#0a2631" /></linearGradient>
                  <linearGradient id="seat-glow" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#38edb6" /><stop offset="1" stopColor="#02aa86" /></linearGradient>
                  <filter id="plan-shadow" x="-30%" y="-30%" width="160%" height="170%"><feGaussianBlur stdDeviation="17" /></filter>
                </defs>
                <ellipse cx="200" cy="246" rx="145" ry="65" fill="#00d995" opacity="0.1" filter="url(#plan-shadow)" />
                <motion.g initial={reducedMotion ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }}>
                  <path d="M200 55 351 130 200 208 49 130Z" fill="url(#hall-surface)" stroke="#31616a" strokeWidth="1.2" />
                  <path d="M49 130v22l151 78v-22L49 130ZM351 130v22l-151 78v-22l151-78Z" fill="#0b2029" stroke="#254b52" />
                  <path d="m200 72 117 58-117 60-117-60 117-58Z" stroke="#6bb2a5" strokeOpacity=".16" strokeDasharray="3 5" />
                  <path d="M143 101 260 160M112 116l117 59M173 86l117 59M143 160l117-59M112 145l117-59M174 175l117-59" stroke="#81c4b2" strokeOpacity=".11" />
                  {Array.from({ length: 16 }, (_, i) => {
                    const row = Math.floor(i / 4);
                    const col = i % 4;
                    const x = 200 + (col - row) * 27;
                    const y = 93 + (col + row) * 14;
                    const delay = 0.6 + (row + col) * 0.16;
                    return <motion.g key={i} initial={reducedMotion ? false : { opacity: 0, y: -18, scale: 0.7 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay, duration: 0.55, ease: "easeOut" }}>
                      <path d={`M${x} ${y - 7} l12 6 -12 6 -12 -6Z`} fill={i % 3 === 0 ? "#2799d1" : "url(#seat-glow)"} fillOpacity=".9" stroke="#b4fff0" strokeOpacity=".55" />
                      <path d={`M${x - 12} ${y - 1} v5 l12 6 v-5Z`} fill="#087f70" /><path d={`M${x + 12} ${y - 1} v5 l-12 6 v-5Z`} fill="#075b56" />
                    </motion.g>;
                  })}
                  <motion.path d="M77 238H323" stroke="#00d995" strokeOpacity=".38" strokeDasharray="2 6" initial={reducedMotion ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 1.3, duration: 1.4 }} />
                  <motion.g initial={reducedMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.1, duration: 0.5 }}>
                    <rect x="130" y="252" width="140" height="32" rx="16" fill="#103c39" stroke="#00d995" strokeOpacity=".35" />
                    <circle cx="149" cy="268" r="5" fill="#00d995" /><path d="m147 268 1.5 1.5 3-3" stroke="#07352d" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                    <text x="161" y="272" fill="#b9f4df" fontSize="10" fontFamily="sans-serif" fontWeight="600" letterSpacing=".5">SEATING READY</text>
                  </motion.g>
                </motion.g>
                {!reducedMotion && <motion.circle cx="200" cy="142" r="122" stroke="#00d995" strokeOpacity=".16" strokeDasharray="2 12" animate={{ rotate: 360 }} style={{ transformOrigin: "200px 142px" }} transition={{ duration: 45, repeat: Infinity, ease: "linear" }} />}
              </svg>
            </div>
            <div className="relative flex items-center justify-between border-t border-white/10 pt-4 text-[10px] font-medium uppercase tracking-[0.14em] text-sidebar-foreground/50"><span>Students</span><span className="h-px w-8 bg-sidebar-primary/40" /><span>Arrange</span><span className="h-px w-8 bg-sidebar-primary/40" /><span className="text-sidebar-primary">Ready</span></div>
          </div>
          <div className="p-6 sm:p-9">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Everything you need</p>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-1">
              {features.map(({ icon: Icon, title, detail }, index) => (
                <motion.li key={title} initial={reducedMotion ? false : { opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + index * 0.08, duration: 0.35 }} className="flex items-start gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="h-4 w-4" /></span>
                  <span><span className="block text-sm font-semibold">{title}</span><span className="block text-xs leading-relaxed text-muted-foreground">{detail}</span></span>
                </motion.li>
              ))}
            </ul>
            <div className="mt-6 rounded-2xl border border-primary/20 bg-primary/5 p-4">
              <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
                <span className="relative mb-1 text-lg font-semibold text-muted-foreground">₹449 / year<motion.span aria-hidden="true" initial={reducedMotion ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 2, duration: 1 }} className="absolute left-0 top-1/2 h-0.5 w-full origin-left bg-current" /></span>
                <motion.span initial={reducedMotion ? false : { opacity: 0, y: 8, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 3.1, duration: 0.65 }} className="inline-flex items-end gap-1"><span className="text-4xl font-bold tracking-tight text-foreground">₹299</span><span className="pb-1 text-sm text-muted-foreground">/ year</span></motion.span>
              </div>
              <p className="mt-1 flex items-center gap-1 text-xs font-medium text-primary"><Check className="h-3.5 w-3.5" /> Premium access for one year</p>
            </div>
            <a href={WHATSAPP_PLAN_REQUEST_URL} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">Get Premium on WhatsApp <ArrowRight className="h-4 w-4" /></a>
            <p className="mt-2 text-center text-xs text-muted-foreground">Chat with our team to complete your upgrade.</p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
