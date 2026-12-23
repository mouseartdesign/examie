import { useState } from "react";
import { apiFetch, authClient } from "@/lib/neon";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { useNavigate, Link } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import AuthSlideshow from "@/components/AuthSlideshow";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [loadingReset, setLoadingReset] = useState(false);
  const navigate = useNavigate();

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return toast.error("Please enter email and password");

    setLoading(true);
    try {
      const { data, error } = await authClient.signIn.email({ email, password });
      if (error || !data?.user) throw new Error(error?.message || "Invalid email or password");
      await apiFetch("/profile", { method: "PATCH", body: JSON.stringify({ email: data.user.email, lastLogin: Date.now() }) });

      toast.success("Logged in successfully");
      navigate("/dashboard");
    } catch (error: any) {
      toast.error(error.message || "Invalid email or password");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!resetEmail) return toast.error("Please enter your email");
    setLoadingReset(true);
    try {
      const { error } = await authClient.requestPasswordReset({ email: resetEmail, redirectTo: `${window.location.origin}/login` });
      if (error) throw new Error(error.message);
      toast.success("Password reset email sent! Check your inbox.");
      setResetOpen(false);
    } catch (error: any) {
      toast.error(error.message || "Unable to send password reset email");
    } finally {
      setLoadingReset(false);
    }
  };

  const handleGoogleAuth = async () => {
    try {
      sessionStorage.setItem("examie_google_onboarding", "1");
      const { error } = await authClient.signIn.social({ provider: "google", callbackURL: `${window.location.origin}/auth/callback` });
      if (error) throw new Error(error.message);
    } catch (error: any) {
      sessionStorage.removeItem("examie_google_onboarding");
      toast.error(error.message || "Google sign-in failed");
    }
  };

  return (
    <div className="flex min-h-screen w-full bg-white font-sans">

      {/* Left Side - Branding */}
      <AuthSlideshow />

      {/* Right Side - Form */}
      <div className="w-full lg:w-[60%] flex flex-col p-6 sm:p-8 md:p-12 lg:px-24 relative">

        {/* Top Logo */}
        <div className="flex justify-center lg:justify-center mb-6 mt-2 lg:mt-0">
          <Link to="/" className="flex items-center gap-2">
            <img src="/examie-logo.png" alt="Examie logo" className="h-10 w-10 object-contain drop-shadow-sm" />
            <span className="font-bold text-2xl tracking-tight text-slate-900">Examie</span>
          </Link>
        </div>

        <div className="w-full max-w-sm mx-auto flex-1 flex flex-col justify-center">
          <div className="space-y-1 mb-6">
            <h2 className="text-3xl font-semibold tracking-tight text-slate-900">Sign In</h2>
            <p className="text-slate-400 text-sm">Please login to continue</p>
          </div>

          <form onSubmit={handleAuth} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-[13px] font-medium text-slate-700">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="h-11 rounded-xl bg-slate-50 border-transparent focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-emerald-500/20 focus-visible:border-emerald-500 transition-all"
              />
            </div>
            <div className="space-y-2 relative">
              <Label htmlFor="password" className="text-[13px] font-medium text-slate-700">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="h-11 rounded-xl bg-slate-50 border-transparent focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-emerald-500/20 focus-visible:border-emerald-500 transition-all pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="flex justify-end pt-2">
                <button 
                  type="button" 
                  onClick={() => {
                    setResetEmail(email);
                    setResetOpen(true);
                  }} 
                  className="text-[13px] font-medium text-emerald-600 hover:underline focus:outline-none"
                >
                  Forgot password?
                </button>
              </div>
            </div>

            <Button
              type="submit"
              className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-base transition-all mt-2"
              disabled={loading}
            >
              {loading ? "Logging in..." : "Login"}
            </Button>
            
            <div className="relative my-3">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-2 text-slate-500">Or continue with</span>
              </div>
            </div>
            
            <Button
              type="button"
              variant="outline"
              className="w-full h-11 rounded-xl border-slate-200 text-slate-700 font-medium text-base hover:bg-slate-50 transition-all"
              onClick={handleGoogleAuth}
            >
              <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              Google
            </Button>
          </form>

          <div className="text-center text-[13px] text-slate-500 mt-6">
            No Account Yet?{" "}
            <Link to="/signup" className="text-emerald-600 font-semibold hover:underline">
              Get Yours Now
            </Link>
          </div>
        </div>

        {/* Footer Links */}
        {/* <div className="mt-auto pt-8 flex justify-center gap-6 text-[12px] text-slate-400 font-medium">
          <Link to="#" className="hover:text-slate-600 transition-colors">Privacy Policy</Link>
          <Link to="#" className="hover:text-slate-600 transition-colors">Terms</Link>
          <Link to="#" className="hover:text-slate-600 transition-colors">FAQ</Link>
        </div> */}
      </div>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="resetEmail">Email address</Label>
              <Input
                id="resetEmail"
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="Enter your email"
                required
              />
            </div>
            <p className="text-xs text-slate-500">
              We will send you a secure link to reset your password via Firebase Auth.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetOpen(false)}>Cancel</Button>
            <Button onClick={handleResetPassword} disabled={loadingReset} className="bg-emerald-600 hover:bg-emerald-700">
              {loadingReset ? "Sending..." : "Send Reset Link"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
