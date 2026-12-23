import { Link, useLocation } from "react-router-dom";
import { LayoutDashboard, Users, Building2, UserCheck, LogOut, Printer, Shield, Settings, CalendarRange, CalendarDays } from "lucide-react";
import { authClient } from "@/lib/neon";
import { useAuth } from "@/components/AuthProvider";
import { SignOutConfirmation } from "@/components/SignOutConfirmation";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";

const navigationGroups = [
  {
    label: "Data & Setup",
    items: [
      { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
      { title: "Students", url: "/students", icon: Users },
      { title: "Exam Halls", url: "/halls", icon: Building2 },
      { title: "Invigilators", url: "/invigilators", icon: UserCheck },
      { title: "Seat Stickers", url: "/stickers", icon: Printer },
      { title: "Settings", url: "/settings", icon: Settings },
    ],
  },
  {
    label: "Exams & Seating",
    items: [
      { title: "Examination Periods", url: "/examination-periods", icon: CalendarRange },
      { title: "One-Off Seating", url: "/exams", icon: CalendarDays },
    ],
  },
];

export function AppSidebar() {
  const { user, profile } = useAuth();
  const location = useLocation();
  const pathname = location.pathname;
  const { toggleSidebar, isMobile, setOpenMobile } = useSidebar();
  
  const isSuperAdmin = user?.email === "admin@esasapp.com";
  const institutionName = profile?.collegeName?.trim() || "Institution";
  const initials = Array.from(institutionName.replace(/\s+/g, "")).slice(0, 2).join("").toUpperCase();
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div
          className="flex items-center gap-2 px-2 py-3 cursor-pointer hover:bg-sidebar-accent hover:text-sidebar-accent-foreground rounded-md transition-colors"
          onClick={toggleSidebar}
        >
          <img src="/examie-logo.png" alt="Examie logo" className="h-9 w-9 shrink-0 object-contain drop-shadow-sm group-data-[collapsible=icon]:-ml-0.3" />
          <div className="flex flex-col leading-tight group-data-[collapsible=icon]:hidden truncate">
            <span className="text-sm font-semibold">Examie</span>
            <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Seat Arrangement</span>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        {navigationGroups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const isCurrentActive =
                    pathname === item.url ||
                    (item.url === "/examination-periods" && pathname.startsWith("/examination"));
                  return (
                    <SidebarMenuItem key={item.url}>
                      <SidebarMenuButton asChild isActive={isCurrentActive}>
                        <Link
                          to={item.url}
                          className="flex items-center gap-2"
                          onClick={() => isMobile && setOpenMobile(false)}
                        >
                          <item.icon className="h-4 w-4" />
                          <span className="flex-1">{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}

        {isSuperAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>Admin</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild isActive={pathname === "/admin"}>
                    <Link to="/admin" className="flex items-center gap-2" onClick={() => isMobile && setOpenMobile(false)}>
                      <Shield className="h-4 w-4 text-blue-500" />
                      <span className="text-blue-500 font-medium">All Users</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter className="p-3 group-data-[collapsible=icon]:p-2">
        <div className="relative overflow-hidden rounded-2xl border border-sidebar-border bg-sidebar-accent p-3.5 text-sidebar-foreground shadow-sm group-data-[collapsible=icon]:overflow-visible group-data-[collapsible=icon]:border-transparent group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0 group-data-[collapsible=icon]:shadow-none">
          {/* <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full border border-sidebar-primary/20 group-data-[collapsible=icon]:hidden" /> */}
          <div className="relative flex items-start gap-2.5 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:items-center">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sidebar-primary text-sm font-bold text-sidebar-primary-foreground group-data-[collapsible=icon]:h-8 group-data-[collapsible=icon]:w-8 group-data-[collapsible=icon]:bg-sidebar-primary group-data-[collapsible=icon]:text-sidebar-primary-foreground" aria-hidden="true">{initials}</div>
            <div className="min-w-0 flex-1 pt-0.5 group-data-[collapsible=icon]:hidden">
              {/* <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-sidebar-foreground/70">Your institution</p> */}
              <p className="mt-0.5 truncate text-sm font-semibold leading-tight" title={institutionName}>{institutionName}</p>
              <p className="mt-1 truncate text-[11px] text-sidebar-foreground/70" title={user?.email}>{user?.email}</p>
            </div>
          </div>
          <div className="relative mt-4 flex items-center justify-between gap-2 group-data-[collapsible=icon]:mt-2 group-data-[collapsible=icon]:justify-center">
            <span className="rounded-full bg-sidebar-primary/15 px-2.5 py-1 text-[10px] font-semibold text-sidebar-primary group-data-[collapsible=icon]:hidden">{profile?.subscriptionPlan?.toLowerCase() === "premium" ? "Premium" : "Free plan"}</span>
            <SignOutConfirmation onConfirm={() => { void authClient.signOut(); }}>
              <button type="button" aria-label="Sign out" title="Sign out" className="flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-sidebar px-3 text-[11px] font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-primary hover:text-sidebar-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white group-data-[collapsible=icon]:h-8 group-data-[collapsible=icon]:w-8 group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:focus-visible:ring-primary">
                <span className="group-data-[collapsible=icon]:hidden">Sign out</span><LogOut className="h-3.5 w-3.5" />
              </button>
            </SignOutConfirmation>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
