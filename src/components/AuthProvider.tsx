import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { apiFetch, authClient } from "@/lib/neon";

export interface AppUser {
  uid: string;
  id: string;
  email: string;
  name?: string;
}

interface AuthContextType {
  user: AppUser | null;
  loading: boolean;
  profile: any;
  isExpired: boolean;
  reloadProfile: () => Promise<void>;
  completeOnboarding: (details: { collegeName: string; whatsappNumber: string }) => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({ user: null, loading: true, profile: null, isExpired: false, reloadProfile: async () => {}, completeOnboarding: async () => {} });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const session = authClient.useSession();
  const [profile, setProfile] = useState<any>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const user = useMemo<AppUser | null>(() => {
    const value = session.data?.user;
    return value ? { uid: value.id, id: value.id, email: value.email, name: value.name } : null;
  }, [session.data?.user]);

  const reloadProfile = async () => {
    if (!user) return setProfile(null);
    setProfileLoading(true);
    try {
      const signupDetails = sessionStorage.getItem("examie_email_signup");
      if (signupDetails) {
        const details = JSON.parse(signupDetails);
        if (details.email === user.email.toLowerCase() && details.collegeName?.trim()) {
          const now = Date.now();
          const created = await apiFetch("/profile", {
            method: "PUT",
            body: JSON.stringify({
              email: user.email,
              collegeName: details.collegeName.trim(),
              whatsappNumber: details.whatsappNumber || "",
              subscriptionPlan: "Free",
              status: "active",
              expiresAt: now + 7 * 24 * 60 * 60 * 1000,
              usageStats: { students: 0, exams: 0, halls: 0 },
              needsOnboarding: false,
              createdAt: now,
              lastLogin: now,
            }),
          });
          setProfile(created.profile);
          sessionStorage.removeItem("examie_email_signup");
          return;
        }
      }
      const result = await apiFetch("/profile");
      if (result.profile) {
        const googleOnboarding = sessionStorage.getItem("examie_google_onboarding") === "1";
        const hasPlaceholderInstitution =
          !String(result.profile.collegeName || "").trim() ||
          String(result.profile.collegeName || "").trim() === String(user.name || "").trim();
        if (googleOnboarding && hasPlaceholderInstitution) {
          const updated = await apiFetch("/profile", {
            method: "PATCH",
            body: JSON.stringify({ collegeName: "", whatsappNumber: result.profile.whatsappNumber || "", needsOnboarding: true }),
          });
          setProfile(updated.profile);
        } else {
          setProfile(result.profile);
        }
      } else {
        const created = await apiFetch("/profile", {
          method: "PUT",
          body: JSON.stringify({
            email: user.email,
            collegeName: "",
            whatsappNumber: "",
            needsOnboarding: true,
            subscriptionPlan: "Free",
            status: "active",
            lastLogin: Date.now(),
          }),
        });
        setProfile(created.profile);
      }
    } finally {
      sessionStorage.removeItem("examie_google_onboarding");
      setProfileLoading(false);
    }
  };

  useEffect(() => {
    if (!user) return void setProfile(null);
    reloadProfile().catch((error) => console.error("Failed to load Neon profile", error));
  }, [user?.uid]);

  const completeOnboarding = async (details: { collegeName: string; whatsappNumber: string }) => {
    const result = await apiFetch("/profile", {
      method: "PATCH",
      body: JSON.stringify({
        collegeName: details.collegeName,
        whatsappNumber: details.whatsappNumber,
        needsOnboarding: false,
      }),
    });
    if (!result.profile) throw new Error("Unable to update institution profile");
    setProfile(result.profile);
  };

  const isExpired = profile?.expiresAt ? profile.expiresAt < Date.now() : false;
  return (
    <AuthContext.Provider value={{ user, loading: session.isPending || profileLoading, profile, isExpired, reloadProfile, completeOnboarding }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
