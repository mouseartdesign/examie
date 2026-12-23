import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { apiFetch } from "@/lib/neon";
import { Link, Navigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Shield, Plus, Settings2, CheckCircle2, Ban, Trash2 } from "lucide-react";
import { format, addDays } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";

interface UserProfile {
  uid: string;
  email: string;
  lastLogin: number;
  collegeName?: string;
  whatsappNumber?: string;
  status?: "active" | "disabled";
  subscriptionPlan?: string;
  expiresAt?: number;
  usageStats?: {
    students: number;
    halls: number;
    exams: number;
  };
}

export default function AdminPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  
  // Create User State
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newCollegeName, setNewCollegeName] = useState("");
  const [newPlan, setNewPlan] = useState("Free");
  const [newValidityDays, setNewValidityDays] = useState("30");
  const [creating, setCreating] = useState(false);

  // Manage User State
  const [managingUser, setManagingUser] = useState<UserProfile | null>(null);
  const [managePlan, setManagePlan] = useState("");
  const [manageStatus, setManageStatus] = useState<"active" | "disabled">("active");
  const [manageValidityDays, setManageValidityDays] = useState("0");
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchUsers = async () => {
    setLoading(true);
    setLoadError("");
    try {
        const { profiles }: { profiles: UserProfile[] } = await apiFetch("/admin/profiles");
        // Sort by most recently logged in
        profiles.sort((a, b) => (b.lastLogin || 0) - (a.lastLogin || 0));
        setUsers(profiles);
      } catch (error: any) {
        console.error("Error fetching users:", error);
        setLoadError(error.message || "Unable to load registered users");
      } finally {
        setLoading(false);
      }
    };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    toast.info("Managed Neon Auth users create their account from the public sign-up page.");
  };

  const handleUpdateUser = async () => {
    if (!managingUser) return;
    setUpdating(true);
    try {
      const updates: any = {
        subscriptionPlan: managePlan,
        status: manageStatus,
      };

      if (managePlan === "Premium" && managingUser.subscriptionPlan !== "Premium") {
        updates.expiresAt = addDays(new Date(), 90).getTime();
      } else if (parseInt(manageValidityDays) > 0) {
         updates.expiresAt = addDays(new Date(managingUser.expiresAt || Date.now()), parseInt(manageValidityDays)).getTime();
      }

      await apiFetch("/admin/profiles", { method: "PATCH", body: JSON.stringify({ uid: managingUser.uid, ...updates }) });
      toast.success("User updated successfully");
      setManagingUser(null);
      fetchUsers();
    } catch (error: any) {
      toast.error(error.message || "Failed to update user");
    } finally {
      setUpdating(false);
    }
  };

  const openManageDialog = (u: UserProfile) => {
    setManagingUser(u);
    setManagePlan(u.subscriptionPlan || "Free");
    setManageStatus(u.status || "active");
    setManageValidityDays("0");
  };

  const handleDeleteUser = async () => {
    if (!managingUser) return;
    const name = managingUser.collegeName || managingUser.email;
    if (!window.confirm(`Delete ${name}? This permanently removes the account and all of its data.`)) return;
    setDeleting(true);
    try {
      await apiFetch("/admin/profiles", { method: "DELETE", body: JSON.stringify({ uid: managingUser.uid }) });
      toast.success("Account deleted successfully");
      setManagingUser(null);
      fetchUsers();
    } catch (error: any) {
      toast.error(error.message || "Failed to delete account");
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => {
    if (user?.email === "admin@esasapp.com") {
      fetchUsers();
    }
  }, [user]);

  if (user?.email !== "admin@esasapp.com") {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-6 max-w-7xl mx-auto w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-semibold flex items-center gap-2">
            <Shield className="h-5 w-5 md:h-6 md:w-6 text-blue-500" /> Super Admin Dashboard
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage colleges, subscriptions, and monitor usage.
          </p>
          <Button asChild variant="outline" className="mt-3"><Link to="/admin/reviews">View reviews</Link></Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-4 gap-6">
        <div className="lg:col-span-1 space-y-6 min-w-0">
          <Card>
            <CardHeader>
              <CardTitle>Create College Account</CardTitle>
              <CardDescription>Add a new institution to the platform.</CardDescription>
            </CardHeader>
            <form onSubmit={handleCreateUser}>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="collegeName">College Name</Label>
                  <Input id="collegeName" placeholder="Darul irfan" value={newCollegeName} onChange={e => setNewCollegeName(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" placeholder="admin@college.edu" value={newEmail} onChange={e => setNewEmail(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input id="password" type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} required minLength={6} />
                </div>
                <div className="space-y-2">
                  <Label>Subscription Plan</Label>
                  <Select value={newPlan} onValueChange={setNewPlan}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Free">Free</SelectItem>
                      <SelectItem value="Premium">Premium</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Validity (Days)</Label>
                  <Input type="number" min="1" value={newValidityDays} onChange={e => setNewValidityDays(e.target.value)} required />
                </div>
              </CardContent>
              <CardFooter>
                <Button type="submit" className="w-full" disabled={creating}>
                  {creating ? "Creating..." : <><Plus className="h-4 w-4 mr-2"/> Create Account</>}
                </Button>
              </CardFooter>
            </form>
          </Card>
        </div>

        <div className="lg:col-span-3 space-y-6 min-w-0">
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Registered Colleges</CardTitle>
              <CardDescription>
                {users.length} total institutions in the system.
              </CardDescription>
            </CardHeader>
        <CardContent className="p-0 sm:p-6">
          <div className="border-y sm:border rounded-none sm:rounded-md overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="whitespace-nowrap">College</TableHead>
                  <TableHead className="whitespace-nowrap">Plan & Status</TableHead>
                  <TableHead className="whitespace-nowrap">Usage</TableHead>
                  <TableHead className="whitespace-nowrap">Expiry</TableHead>
                  <TableHead className="text-right whitespace-nowrap">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-6 text-muted-foreground">
                      Loading users...
                    </TableCell>
                  </TableRow>
                ) : loadError ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-6 text-center text-destructive">
                      <div>{loadError}</div>
                      <Button variant="outline" size="sm" className="mt-3" onClick={fetchUsers}>
                        Try Again
                      </Button>
                    </TableCell>
                  </TableRow>
                ) : users.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-6 text-muted-foreground">
                      No users found.
                    </TableCell>
                  </TableRow>
                ) : (
                  users.map((u) => {
                    const isExpired = u.expiresAt ? u.expiresAt < Date.now() : false;
                    const isDisabled = u.status === "disabled";
                    
                    return (
                      <TableRow key={u.uid} className={isDisabled ? "bg-muted/50" : ""}>
                        <TableCell className="min-w-[150px]">
                          <div className="font-medium">{u.collegeName || "Unknown College"}</div>
                          <div className="text-xs text-muted-foreground">{u.email}</div>
                          {u.whatsappNumber && (
                            <div className="text-[11px] text-emerald-600 font-mono mt-0.5">
                              WA: {u.whatsappNumber}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm">{u.subscriptionPlan || "N/A"}</span>
                            {isDisabled ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
                                <Ban className="h-3 w-3" /> Disabled
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600">
                                <CheckCircle2 className="h-3 w-3" /> Active
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <div className="text-xs space-y-0.5">
                            <div>Students: <span className="font-medium">{u.usageStats?.students || 0}</span></div>
                            <div>Exams: <span className="font-medium">{u.usageStats?.exams || 0}</span></div>
                            <div>Halls: <span className="font-medium">{u.usageStats?.halls || 0}</span></div>
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <div className={`text-sm ${isExpired ? 'text-destructive font-semibold' : ''}`}>
                            {u.expiresAt ? format(new Date(u.expiresAt), "MMM d, yyyy") : "Never"}
                            {isExpired && <span className="ml-2 text-xs">(Expired)</span>}
                          </div>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <Button variant="outline" size="sm" onClick={() => openManageDialog(u)}>
                            <Settings2 className="h-4 w-4 mr-2" /> Manage
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
        </div>
      </div>

      {/* Manage User Dialog */}
      <Dialog open={!!managingUser} onOpenChange={(open) => !open && setManagingUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage Subscription</DialogTitle>
            <DialogDescription>
              Update the subscription, status, and validity for {managingUser?.collegeName || managingUser?.email}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Subscription Plan</Label>
              <Select value={managePlan} onValueChange={setManagePlan}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Free">Free</SelectItem>
                  <SelectItem value="Premium">Premium</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-2">
              <Label>Add Validity (Days)</Label>
              <Input type="number" min="0" value={manageValidityDays} onChange={e => setManageValidityDays(e.target.value)} />
              <p className="text-xs text-muted-foreground">Current expiry: {managingUser?.expiresAt ? format(new Date(managingUser.expiresAt), "MMM d, yyyy") : "N/A"}. Enter days to extend.</p>
            </div>

            <div className="space-y-2 pt-4 border-t">
              <Label className="text-destructive">Danger Zone</Label>
              <Select value={manageStatus} onValueChange={(v: any) => setManageStatus(v)}>
                <SelectTrigger className={manageStatus === 'disabled' ? 'border-destructive text-destructive' : ''}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Account Active</SelectItem>
                  <SelectItem value="disabled">Account Disabled</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Disabling an account immediately locks the user out of the application.</p>
              <Button type="button" variant="destructive" className="w-full mt-2" onClick={handleDeleteUser} disabled={deleting || updating}>
                <Trash2 className="h-4 w-4 mr-2" /> {deleting ? "Deleting..." : "Delete Account"}
              </Button>
              <p className="text-xs text-destructive/80">This permanently deletes the account and all institution data.</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setManagingUser(null)}>Cancel</Button>
            <Button onClick={handleUpdateUser} disabled={updating}>{updating ? "Saving..." : "Save Changes"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
