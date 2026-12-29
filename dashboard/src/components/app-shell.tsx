import { useQuery } from "@tanstack/react-query"
import {
  Activity,
  Ban,
  BarChart3,
  Building2,
  Download,
  Eye,
  FileText,
  Images,
  LayoutDashboard,
  LogOut,
  Receipt,
  ScrollText,
  Settings,
  Sparkles,
  Users,
} from "lucide-react"
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router"

import { Button } from "@/components/ui/button"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar"
import { upgrade, UpgradeDialog, usePlan } from "@/components/plans"
import { Logo, Pill } from "@/components/shared"
import { ThemeMenu } from "@/components/theme-picker"
import { api, getSession, setSession, type Me, type Role } from "@/lib/api"

const NAV = {
  company: [
    { to: "/app", label: "Overview", icon: LayoutDashboard },
    { to: "/app/people", label: "People", icon: Users },
    { to: "/app/activity", label: "Activity", icon: Activity },
    { to: "/app/screenshots", label: "Screenshots", icon: Images },
    { to: "/app/rules", label: "Block rules", icon: Ban },
    { to: "/app/reports", label: "Reports", icon: BarChart3 },
    { to: "/app/billing", label: "Billing", icon: Receipt },
    { to: "/app/settings", label: "Settings", icon: Settings },
  ],
  super: [
    { to: "/admin", label: "Overview", icon: LayoutDashboard },
    { to: "/admin/insights", label: "Insights", icon: BarChart3 },
    { to: "/admin/visits", label: "Visits", icon: Eye },
    { to: "/admin/companies", label: "Companies", icon: Building2 },
    { to: "/admin/subscriptions", label: "Subscriptions", icon: Receipt },
    { to: "/admin/legal", label: "Legal pages", icon: FileText },
    { to: "/admin/updates", label: "App updates", icon: Download },
    { to: "/admin/audit", label: "Audit log", icon: ScrollText },
    { to: "/admin/settings", label: "Settings", icon: Settings },
  ],
}

function Navigation({ role }: { role: Role }) {
  const { pathname } = useLocation()
  const { setOpenMobile } = useSidebar()
  return (
    <SidebarMenu>
      {NAV[role].map(({ to, label, icon: Icon }) => (
        <SidebarMenuItem key={to}>
          <SidebarMenuButton
            asChild
            isActive={to === "/app" || to === "/admin" ? pathname === to : pathname.startsWith(to)}
          >
            <NavLink to={to} end onClick={() => setOpenMobile(false)}>
              <Icon />
              <span>{label}</span>
            </NavLink>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  )
}

export function AppShell({ role }: { role: Role }) {
  const navigate = useNavigate()
  const session = getSession()
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api<Me>("/company/me"),
    enabled: role === "company" && session?.role === "company",
  })

  const plan = usePlan()

  if (session?.role !== role) return <Navigate to="/signin" replace />

  const signOut = () => {
    setSession(null)
    navigate("/signin")
  }

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="p-4">
          <Logo />
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <Navigation role={role} />
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="border-t p-4">
          {plan.data?.id === "free" && (
            <button type="button" onClick={() => upgrade()} className="lift mb-2 rounded-xl bg-deep p-3 text-left text-white">
              <span className="flex items-center gap-2 text-sm font-bold"><Sparkles className="size-4 text-brand" /> Upgrade to Pro</span>
              <span className="mt-1 block text-xs text-white/70">Keep screenshots longer and export reports.</span>
            </button>
          )}
          <p className="truncate text-sm font-semibold">{role === "super" ? "Platform admin" : me.data?.company_name}</p>
          {me.data && <p className="truncate text-xs text-muted-foreground">{me.data.email}</p>}
          <Button variant="outline" size="sm" onClick={signOut}>
            <LogOut /> Sign out
          </Button>
        </SidebarFooter>
      </Sidebar>
      {role === "company" && <UpgradeDialog />}
      <SidebarInset className="min-w-0 bg-background">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b bg-card px-4">
          <SidebarTrigger />
          <div className="flex min-w-0 items-center gap-2">
            {me.isError ? <Pill tone="danger">{me.error.message}</Pill> : <Pill tone="success">Connected</Pill>}
            <ThemeMenu />
          </div>
        </header>
        <div className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-6">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
