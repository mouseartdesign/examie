import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from "react-router-dom";
// Force HMR reload for router
import { SidebarProvider } from "@/components/ui/sidebar";
import { EsasProvider } from "@/lib/esas/store";
import { Toaster } from "@/components/ui/sonner";
import { AppSidebar } from "@/components/AppSidebar";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { ShieldAlert, Clock } from "lucide-react";
import { openUpgradePlan, UpgradePlanDialog } from "@/components/UpgradePlanDialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEffect, useState } from "react";
import { toast } from "sonner";

// Pages
import IndexPage from "./routes/index";
import StudentsPage from "./routes/students";
import HallsPage from "./routes/halls";
import ExamsPage from "./routes/exams";
import InvigilatorsPage from "./routes/invigilators";
import ExaminationPeriodsPage from "./routes/examination-periods";
import ExaminationPage from "./routes/examination";
import GeneratePage from "./routes/generate";
import HistoryPage from "./routes/history";
import PreviewPage from "./routes/preview.$examId";
import LoginPage from "./routes/login";
import SignupPage from "./routes/signup";
import StickersPage from "./routes/stickers";
import AdminPage from "./routes/admin";
import AdminReviewsPage from "./routes/admin-reviews";
import SettingsPage from "./routes/settings";
import LandingPage from "./routes/landing";
import DutyPortalPage from "./routes/duty-portal";

const queryClient = new QueryClient();

function AppSkeleton() {
  return (
    <div className="min-h-screen flex w-full bg-background overflow-hidden">
      {/* Fake Sidebar */}
      <div className="w-64 border-r bg-card hidden md:flex flex-col">
        <div className="h-14 border-b flex items-center px-4">
          <div className="h-6 w-6 rounded bg-muted animate-pulse"></div>
          <div className="ml-3 h-4 w-32 rounded bg-muted animate-pulse"></div>
        </div>
        <div className="p-4 space-y-4">
          <div className="space-y-2">
            <div className="h-3 w-16 bg-muted/60 rounded animate-pulse mb-4"></div>
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-9 w-full bg-muted rounded-md animate-pulse"></div>
            ))}
          </div>
          <div className="space-y-2 pt-4">
            <div className="h-3 w-16 bg-muted/60 rounded animate-pulse mb-4"></div>
            {[1, 2].map(i => (
              <div key={i} className="h-9 w-full bg-muted rounded-md animate-pulse"></div>
            ))}
          </div>
        </div>
      </div>
      
      {/* Fake Main Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b bg-card/80 flex items-center px-4 shrink-0">
          <div className="h-8 w-8 rounded-md bg-muted animate-pulse md:hidden"></div>
          <div className="h-6 w-6 rounded bg-muted animate-pulse ml-2 md:hidden"></div>
        </header>
        <main className="flex-1 p-6 space-y-6 overflow-hidden">
          <div className="h-8 w-48 bg-muted rounded animate-pulse"></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            {[1, 2, 3, 4, 5, 6].map(i => (
               <div key={i} className="h-24 bg-card border rounded-xl animate-pulse"></div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-6">
            <div className="h-64 bg-card border rounded-xl animate-pulse"></div>
            <div className="h-64 bg-card border rounded-xl animate-pulse"></div>
          </div>
        </main>
      </div>
    </div>
  );
}

function OnboardingModal({ profile }: { profile: any }) {
  const { completeOnboarding } = useAuth();
  const [collegeName, setCollegeName] = useState(profile?.collegeName || "");
  const [whatsappNumber, setWhatsappNumber] = useState(profile?.whatsappNumber || "");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collegeName.trim()) return;
    setLoading(true);
    try {
      await completeOnboarding({
        collegeName: collegeName.trim(),
        whatsappNumber: whatsappNumber.trim() || "",
      });
      toast.success("Institution details saved");
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : "Unable to save institution details");
    } finally {
      setLoading(false);
    }
  };

  if (!profile?.needsOnboarding) return null;

  return (
    <Dialog open={true}>
      <DialogContent 
        className="sm:max-w-md [&>button]:hidden"
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Welcome to Examie!</DialogTitle>
          <DialogDescription>
            Please provide your institution details to finish setting up your account.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="collegeName">Institution Name</Label>
            <Input
              id="collegeName"
              value={collegeName}
              onChange={(e) => setCollegeName(e.target.value)}
              placeholder="e.g. Darul irfan"
              required
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="onboardingWhatsapp">WhatsApp Number</Label>
              <span className="text-[11px] text-muted-foreground font-normal">Optional</span>
            </div>
            <Input
              id="onboardingWhatsapp"
              type="tel"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="e.g. +91 98765 43210"
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={loading} className="w-full bg-emerald-600 hover:bg-emerald-700">
              {loading ? "Saving..." : "Save & Continue"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <AppSkeleton />;
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

function AuthCallbackPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      navigate("/dashboard", { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      if (!user && !loading) navigate("/login", { replace: true });
    }, 5000);
    return () => window.clearTimeout(timeout);
  }, [user, loading, navigate]);

  return <AppSkeleton />;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, profile, isExpired } = useAuth();

  if (loading) {
    return <AppSkeleton />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.email !== "admin@esasapp.com") {
    if (profile?.status === "disabled") {
      return (
        <div className="flex h-screen w-full flex-col items-center justify-center bg-background p-6 text-center space-y-4">
          <ShieldAlert className="h-12 w-12 text-destructive" />
          <h1 className="text-2xl font-bold">Account Disabled</h1>
          <p className="text-muted-foreground max-w-sm">Your account has been disabled by the administrator. Please contact support.</p>
        </div>
      );
    }
  }

  return (
    <>
      {profile?.needsOnboarding && <OnboardingModal profile={profile} />}
      {isExpired && (
        <div className="bg-destructive text-destructive-foreground px-4 py-2 text-center text-sm font-medium print:hidden">
          Your free trial has expired. You are currently in view-only mode.
          <button type="button" onClick={openUpgradePlan} className="cursor-pointer underline ml-2 font-bold hover:text-white/80">Upgrade now</button>
        </div>
      )}
      {children}
    </>
  );
}

function HeaderContent() {
  const { profile } = useAuth();
  return (
    <>
      <SidebarTrigger />
      <img src="/examie-logo.png" alt="Examie logo" className="h-7 w-7 object-contain drop-shadow-sm" />
      <div className="text-sm font-medium">Examie</div>
      
      {profile?.subscriptionPlan === "Free" && (
        <div className="ml-auto flex items-center gap-3">
          <span className="text-xs text-amber-600 bg-amber-50 px-2.5 py-1 rounded-md font-medium border border-amber-200">
            You are in free demo
          </span>
          <button type="button" onClick={openUpgradePlan} className="cursor-pointer text-xs bg-emerald text-white px-3 py-1.5 rounded-md font-semibold hover:bg-emerald/90 transition-colors shadow-sm inline-flex items-center gap-1.5">Buy Plan</button>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <EsasProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
              <Route path="/signup" element={<PublicRoute><SignupPage /></PublicRoute>} />
              <Route path="/auth/callback" element={<AuthCallbackPage />} />
              <Route path="/duty/:slug" element={<DutyPortalPage />} />
              <Route path="/" element={<LandingPage />} />
              <Route path="*" element={
                <ProtectedRoute>
                  <SidebarProvider>
                    <div className="min-h-screen flex w-full print:block print:min-h-0 print:h-auto print:overflow-visible">
                      <AppSidebar />
                      <div className="flex-1 flex flex-col min-w-0 print:block print:h-auto print:overflow-visible">
                        <header className="sticky top-0 z-40 h-14 shrink-0 flex items-center gap-3 border-b bg-card/80 backdrop-blur-md px-4 no-print">
                          <HeaderContent />
                        </header>
                        <main className="flex-1 overflow-auto print:overflow-visible print:block print:h-auto">
                          <Routes>
                            <Route path="/dashboard" element={<IndexPage />} />
                            <Route path="/examination-periods" element={<ExaminationPeriodsPage />} />
                            <Route path="/examination/:periodId" element={<ExaminationPage />} />
                            <Route path="/students" element={<StudentsPage />} />
                            <Route path="/halls" element={<HallsPage />} />
                            <Route path="/exams" element={<ExamsPage />} />
                            <Route path="/invigilators" element={<InvigilatorsPage />} />
                            <Route path="/generate" element={<GeneratePage />} />
                            <Route path="/history" element={<HistoryPage />} />
                            <Route path="/settings" element={<SettingsPage />} />
                            <Route path="/stickers" element={<StickersPage />} />
                            <Route path="/admin" element={<AdminPage />} />
                            <Route path="/admin/reviews" element={<AdminReviewsPage />} />
                            <Route path="/preview/:examId" element={<PreviewPage />} />
                            <Route path="*" element={<Navigate to="/dashboard" replace />} />
                          </Routes>
                        </main>
                      </div>
                    </div>
                  </SidebarProvider>
                </ProtectedRoute>
              } />
            </Routes>
          </BrowserRouter>
          <UpgradePlanDialog />
          <Toaster />
        </EsasProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
