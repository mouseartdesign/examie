import { useState, useEffect } from "react";
import { useEsas } from "@/lib/esas/store";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { seatLabel } from "@/lib/esas/allocator";
import { toast } from "sonner";
import { Settings } from "lucide-react";
import { MessageCircle, BookOpen, KeyRound, Star } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { format as formatDate } from "date-fns";
import { authClient, apiFetch } from "@/lib/neon";

export default function SettingsPage() {
  const { settings, updateSettings } = useEsas();
  const { user, profile } = useAuth();
  const [format, setFormat] = useState(settings?.seatCodeFormat || "H{hall}-S{seat}");
  const [customFormat, setCustomFormat] = useState("");
  const [guideOpen, setGuideOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [review, setReview] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [reviewPrompt, setReviewPrompt] = useState(false);
  
  useEffect(() => {
    if (settings?.seatCodeFormat) {
      if (
        [
          "{hall}{row_letter}{col}",
          "H{hall}-S{seat}",
          "H{hall}-R{row}-C{col}",
          "H{hall}-{row_letter}{col_padded}"
        ].includes(settings.seatCodeFormat)
      ) {
        setFormat(settings.seatCodeFormat);
      } else {
        setFormat("custom");
        setCustomFormat(settings.seatCodeFormat);
      }
    }
  }, [settings]);

  useEffect(() => {
    const createdAt = Number(profile?.createdAt || 0);
    if (createdAt && Date.now() - createdAt >= 24 * 60 * 60 * 1000 && !localStorage.getItem("examie_review_prompt_dismissed")) setReviewPrompt(true);
  }, [profile?.createdAt]);

  const handleSave = () => {
    const finalFormat = format === "custom" ? customFormat : format;
    if (!finalFormat.trim()) {
      toast.error("Format cannot be empty");
      return;
    }
    updateSettings({ ...settings, seatCodeFormat: finalFormat });
    toast.success("Settings saved successfully");
  };

  const previewStr = format === "custom" ? customFormat : format;
  const expiry = profile?.expiresAt ? formatDate(new Date(profile.expiresAt), "MMM d, yyyy") : "No expiry date";
  const changePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!currentPassword) return toast.error("Enter your current password");
    if (newPassword.length < 8) return toast.error("Password must be at least 8 characters");
    if (newPassword !== confirmPassword) return toast.error("New passwords do not match");
    setChangingPassword(true);
    try {
      const { error } = await authClient.changePassword({ currentPassword, newPassword });
      if (error) throw new Error(error.message || "Unable to change password");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password changed successfully");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to change password");
    } finally {
      setChangingPassword(false);
    }
  };
  const submitReview = async () => {
    if (!rating) return toast.error("Please choose a star rating");
    if (!review.trim()) return toast.error("Please enter your review message");
    try {
      await apiFetch("/reviews", { method: "POST", body: JSON.stringify({ rating, review: review.trim() }) });
      setReviewOpen(false); setReview(""); setRating(0);
      toast.success("Review submitted. Thank you!");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Unable to submit review"); }
  };

  return (
    <div className="min-h-full bg-muted/20 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-1 border-b pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Workspace settings</p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold tracking-tight"><Settings className="h-6 w-6 text-primary" /> Settings</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage your account, preferences, and Examie support.</p>
        </div>
        <div className="rounded-full border bg-card px-3 py-1.5 text-xs text-muted-foreground shadow-sm">{profile?.subscriptionPlan || "Free"} plan</div>
      </div>

      <Card className="hidden">
        <CardHeader>
          <CardTitle>Seat Code Format</CardTitle>
          <CardDescription>
            Choose how seat labels are generated across the application (for printing stickers, generating arrangements, etc.)
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label>Code Model</Label>
            <Select value={format} onValueChange={setFormat}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="{hall}{row_letter}{col}">Hall + Row Letter + Col (e.g. 2A3)</SelectItem>
                <SelectItem value="H{hall}-S{seat}">Hall + Seat Number (e.g. H2-S15)</SelectItem>
                <SelectItem value="H{hall}-R{row}-C{col}">Hall + Row + Col (e.g. H2-R3-C5)</SelectItem>
                <SelectItem value="H{hall}-{row_letter}{col_padded}">Hall Prefix + Row Letter + Col Padded (e.g. H2-A03)</SelectItem>
                <SelectItem value="custom">Custom Format...</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {format === "custom" && (
            <div className="space-y-2 border-l-2 border-primary/50 pl-4 py-2">
              <Label>Custom Format String</Label>
              <Input 
                value={customFormat} 
                onChange={(e) => setCustomFormat(e.target.value)} 
                placeholder="e.g. {hall}-{row_letter}-{col}"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Available placeholders: <code className="bg-muted px-1 rounded">{`{hall}`}</code>, <code className="bg-muted px-1 rounded">{`{row_letter}`}</code> (A, B, C), <code className="bg-muted px-1 rounded">{`{row}`}</code> (1, 2, 3), <code className="bg-muted px-1 rounded">{`{col}`}</code>, <code className="bg-muted px-1 rounded">{`{col_padded}`}</code> (01, 02), <code className="bg-muted px-1 rounded">{`{seat}`}</code> (15), <code className="bg-muted px-1 rounded">{`{seat_padded}`}</code>
              </p>
            </div>
          )}

          <div className="bg-muted/50 p-4 rounded-md flex items-center justify-between">
            <div className="space-y-0.5">
              <Label className="text-muted-foreground text-xs uppercase tracking-wider">Live Preview</Label>
              <p className="text-sm">For Hall 4, Row 3 (C), Column 6</p>
            </div>
            <div className="text-2xl font-mono font-bold px-4 py-2 bg-background rounded border shadow-sm">
              {seatLabel("4", 2, 5, previewStr || " ", 10)}
            </div>
          </div>
        </CardContent>
        <CardFooter>
          <Button onClick={handleSave}>Save Settings</Button>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader><CardTitle>Account details</CardTitle><CardDescription>Your institution account and subscription information.</CardDescription></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border bg-muted/20 p-3"><Label className="text-[11px] uppercase tracking-wide text-muted-foreground">Institution</Label><p className="mt-1 truncate font-medium">{profile?.collegeName || "Not provided"}</p></div>
          <div className="rounded-lg border bg-muted/20 p-3"><Label className="text-[11px] uppercase tracking-wide text-muted-foreground">Email</Label><p className="mt-1 truncate font-medium">{user?.email || "—"}</p></div>
          <div className="rounded-lg border bg-muted/20 p-3"><Label className="text-[11px] uppercase tracking-wide text-muted-foreground">Plan</Label><p className="mt-1 font-medium">{profile?.subscriptionPlan || "Free"}</p></div>
          <div className="rounded-lg border bg-primary/5 p-3"><Label className="text-[11px] uppercase tracking-wide text-muted-foreground">Expiry date</Label><p className="mt-1 font-medium text-primary">{expiry}</p></div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
      <div className="space-y-4">
        <div><h2 className="text-sm font-semibold">Preferences</h2><p className="text-xs text-muted-foreground">Customize how seating labels appear across Examie.</p></div>
        <Card className="shadow-sm"><CardHeader><CardTitle className="text-base">Seat code format</CardTitle><CardDescription>Choose how seat labels appear across the application.</CardDescription></CardHeader><CardContent className="space-y-4"><Select value={format} onValueChange={setFormat}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="{hall}{row_letter}{col}">Hall + Row Letter + Col</SelectItem><SelectItem value="H{hall}-S{seat}">Hall + Seat Number</SelectItem><SelectItem value="H{hall}-R{row}-C{col}">Hall + Row + Col</SelectItem><SelectItem value="H{hall}-{row_letter}{col_padded}">Hall Prefix + Row Letter + Col Padded</SelectItem><SelectItem value="custom">Custom Format...</SelectItem></SelectContent></Select>{format === "custom" && <Input value={customFormat} onChange={(e) => setCustomFormat(e.target.value)} placeholder="e.g. {hall}-{row_letter}-{col}" />}<div className="rounded-lg border bg-muted/20 p-4"><p className="text-xs text-muted-foreground">Live preview</p><p className="mt-1 font-mono text-lg font-semibold">{seatLabel("4", 2, 5, previewStr || " ", 10)}</p></div></CardContent><CardFooter><Button onClick={handleSave}>Save format</Button></CardFooter></Card>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <Card><CardHeader><CardTitle className="flex items-center gap-2"><MessageCircle className="h-5 w-5 text-emerald-600" />Help desk</CardTitle><CardDescription>Need assistance? Contact us on WhatsApp.</CardDescription></CardHeader><CardFooter><Button asChild><a href="https://wa.me/918593826375" target="_blank" rel="noreferrer">WhatsApp: 8593826375</a></Button></CardFooter></Card>
        <Card><CardHeader><CardTitle className="flex items-center gap-2"><BookOpen className="h-5 w-5" />Use guide</CardTitle><CardDescription>Learn how to use Examie.</CardDescription></CardHeader><CardFooter><Button variant="outline" onClick={() => setGuideOpen(true)}>Open guide</Button></CardFooter></Card>
        <Card><form onSubmit={changePassword}><CardHeader><CardTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5" />Change password</CardTitle><CardDescription>Enter your current password and choose a new one. For Google sign-in, manage your password with Google.</CardDescription></CardHeader><CardContent className="space-y-3"><div className="space-y-1"><Label htmlFor="current-password">Current password</Label><Input id="current-password" type="password" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></div><div className="space-y-1"><Label htmlFor="new-password">New password</Label><Input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></div><div className="space-y-1"><Label htmlFor="confirm-password">Confirm new password</Label><Input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></div></CardContent><CardFooter><Button type="submit" variant="outline" disabled={changingPassword}>{changingPassword ? "Changing password..." : "Change password"}</Button></CardFooter></form></Card>
        <Card><CardHeader><CardTitle className="flex items-center gap-2"><Star className="h-5 w-5" />Review Examie</CardTitle><CardDescription>Rate your experience and send feedback to the admin.</CardDescription></CardHeader><CardFooter><Button variant="outline" onClick={() => setReviewOpen(true)}>Write a review</Button></CardFooter></Card>
      </div>
      </div>
      </div>
      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Examie website guide</DialogTitle>
            <DialogDescription>Follow these steps to prepare and manage an examination.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {[
              ["1. Check your dashboard", "Open Dashboard for an overview of your workspace and recent examination activity. Use the navigation menu to move between the areas below."],
              ["2. Add students", "Open Students to add student records or import them from a file. Check names, admission numbers, and classes before confirming an import; you can edit records later."],
              ["3. Set up halls", "Open Halls and create each examination hall. Configure its seating layout and aisles, then use the live preview to block seats that should not be allocated."],
              ["4. Create an examination period", "Open Examination Periods, create a period, and open it to build its timetable. Add sessions individually or import a timetable, then review the dates and subjects."],
              ["5. Generate and review seating", "For an examination session, select the students and halls and generate the seating arrangement. Open its preview to check the allocation and make any necessary adjustments before printing or exporting."],
              ["6. Manage invigilators", "Add or import staff on the Invigilators page. Assign invigilators to halls from the arrangement preview and review their duties before sharing or printing them."],
              ["7. Print seat labels", "Open Stickers, select the halls and configure the label layout. Check the preview before printing seat codes."],
              ["8. Find previous arrangements", "Use Exams and History to find existing examinations and reopen available seating previews."],
              ["9. Update settings or get help", "In Settings, choose and save a seat code format, view account details, change your password, contact the help desk, or send a review. Some features and capacity limits depend on your plan."],
            ].map(([title, description]) => (
              <div key={title} className="rounded-lg border bg-muted/20 p-3">
                <p className="font-medium">{title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{description}</p>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Review Examie</DialogTitle><DialogDescription>Choose a rating and write a message for the admin.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div className="flex gap-1" aria-label="Star rating" onMouseLeave={() => setHoveredRating(0)}>
              {[1, 2, 3, 4, 5].map((star) => (
                <button type="button" key={star} onClick={() => setRating(star)} onMouseEnter={() => setHoveredRating(star)} className={`cursor-pointer text-3xl transition-colors ${(hoveredRating || rating) >= star ? "text-amber-400" : "text-muted-foreground/30"}`} aria-label={`${star} stars`} aria-pressed={rating === star}>?</button>
              ))}
            </div>
            <div className="space-y-2">
              <Label htmlFor="review-message">Your review</Label>
              <textarea id="review-message" required maxLength={5000} className="min-h-28 w-full rounded-md border bg-background p-3 text-sm outline-none focus:ring-2 focus:ring-ring" placeholder="Tell us what you think..." value={review} onChange={(e) => setReview(e.target.value)} />
            </div>
            <Button onClick={submitReview}>Send review</Button>
          </div>
        </DialogContent>
      </Dialog>    </div>
  );
}
