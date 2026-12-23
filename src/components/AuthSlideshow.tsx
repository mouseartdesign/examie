import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

const SLIDES = [
  {
    id: 1,
    title1: "Empower",
    title2: "your exam management",
    visual: (
      <div className="absolute inset-0 bg-white/40 backdrop-blur-3xl rounded-[2.5rem] shadow-2xl border border-white/60 transform rotate-[-3deg] p-8 space-y-6">
        <div className="flex gap-4">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 flex-1">
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Seating Efficiency</div>
            <div className="text-3xl font-bold text-slate-800">98.4%</div>
            <div className="inline-block mt-2 bg-emerald-100 text-emerald-700 text-xs px-2 py-0.5 rounded-full font-medium">↑ 12.76%</div>
          </div>
          <div className="bg-gradient-to-r from-emerald-50 to-teal-50 rounded-2xl shadow-sm border border-emerald-100 p-6 flex-1 relative overflow-hidden">
            <div className="text-xs font-semibold text-slate-500 mb-2 flex items-center gap-1">Needs Attention <span className="text-[10px] w-4 h-4 inline-flex items-center justify-center rounded-full border border-slate-400 text-slate-500">i</span></div>
            <div className="text-3xl font-bold text-slate-800">0</div>
            <div className="text-sm text-slate-500 mt-1">Conflicts</div>
            <div className="absolute bottom-4 right-4 bg-emerald-900 text-white text-[10px] px-3 py-1.5 rounded-full font-medium">See Details ›</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 h-64 relative overflow-hidden">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-8">Average Arrangements</div>
          <svg viewBox="0 0 400 150" className="w-full h-full opacity-70">
            <path d="M0,80 Q50,30 100,70 T200,90 T300,50 T400,20" fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" />
            <path d="M0,100 Q40,120 80,90 T180,120 T280,100 T400,60" fill="none" stroke="#6ee7b7" strokeWidth="3" strokeLinecap="round" />
            <circle cx="100" cy="70" r="5" fill="white" stroke="#10b981" strokeWidth="2" />
            <rect x="105" y="45" width="135" height="30" rx="4" fill="white" stroke="#E2E8F0" />
            <text x="115" y="63" fontSize="10" fill="#94A3B8">Jul 9, 2026</text>
            <text x="230" y="63" fontSize="11" fill="#1E293B" fontWeight="bold" textAnchor="end">1,845</text>
          </svg>
        </div>
      </div>
    )
  },
  {
    id: 2,
    title1: "Automate",
    title2: "your seating plans",
    visual: (
      <div className="absolute inset-0 bg-white/40 backdrop-blur-3xl rounded-[2.5rem] shadow-2xl border border-white/60 transform rotate-[2deg] p-8 space-y-4">
        <div className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-4">Generated Hall Map</div>
        <div className="grid grid-cols-4 gap-3">
          {Array.from({ length: 16 }).map((_, i) => (
            <div key={i} className={`h-12 rounded-xl flex items-center justify-center text-xs font-bold ${[2, 5, 11, 14].includes(i) ? 'bg-rose-100 text-rose-700' : 'bg-white shadow-sm border border-slate-100 text-slate-600'}`}>
              {[2, 5, 11, 14].includes(i) ? 'BLOCKED' : `Seat ${i + 1}`}
            </div>
          ))}
        </div>
        <div className="absolute bottom-6 right-6 bg-emerald-600 text-white px-4 py-2 rounded-full text-sm font-medium shadow-lg">
          Print Stickers
        </div>
      </div>
    )
  },
  {
    id: 3,
    title1: "Simplify",
    title2: "your administration",
    visual: (
      <div className="absolute inset-0 bg-white/40 backdrop-blur-3xl rounded-[2.5rem] shadow-2xl border border-white/60 transform rotate-[-1deg] p-8">
        <div className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-6">Recent Exams</div>
        <div className="space-y-4">
          {[1, 2, 3].map((_, i) => (
            <div key={i} className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100 flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-800">Semester {i + 1} Internal</div>
                <div className="text-xs text-slate-400 mt-1">Generated exactly {i + 2} days ago</div>
              </div>
              <div className="bg-emerald-50 text-emerald-600 text-xs px-3 py-1 rounded-full font-medium">
                {240 - i * 15} Seated
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }
];

export default function AuthSlideshow() {
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % SLIDES.length);
    }, 5000); // 5 seconds per slide
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="hidden lg:flex lg:w-[40%] p-6">
      <div className="relative w-full h-full bg-gradient-to-br from-emerald-50 to-teal-50 overflow-hidden flex flex-col p-16 rounded-[2.5rem]">
        {/* Pagination Dots */}
        <div className="absolute top-12 right-12 flex gap-2 z-20">
          {SLIDES.map((_, i) => (
            <button
              key={i}
              onClick={() => setCurrentIndex(i)}
              className={`w-2 h-2 rounded-full transition-all duration-300 ${i === currentIndex ? "bg-emerald-600 w-6" : "bg-emerald-600/30 hover:bg-emerald-600/60"}`}
            />
          ))}
        </div>

        {/* Top Logo */}
        <div className="relative z-20 flex items-center gap-3">
          <img src="/examie-logo.png" alt="Examie logo" className="h-11 w-11 object-contain drop-shadow-sm" />
          <span className="font-bold text-2xl tracking-tight text-emerald-950">Examie</span>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={currentIndex}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.5 }}
            className="relative z-10 space-y-2 mt-8 h-32"
          >
            <h1 className="text-6xl font-bold tracking-tight text-emerald-900">
              {SLIDES[currentIndex].title1}
            </h1>
            <p className="text-2xl text-emerald-800/60 font-light tracking-wide">
              {SLIDES[currentIndex].title2}
            </p>
          </motion.div>
        </AnimatePresence>

        <div className="relative mt-8 w-[120%] -left-[10%] h-[500px] flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentIndex}
              initial={{ opacity: 0, scale: 0.95, filter: "blur(10px)" }}
              animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, scale: 1.05, filter: "blur(10px)" }}
              transition={{ duration: 0.8, ease: "easeInOut" }}
              className="absolute inset-0"
            >
              {SLIDES[currentIndex].visual}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
