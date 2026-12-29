import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { BrowserRouter, Navigate, Route, Routes } from "react-router"

import { AppShell } from "@/components/app-shell"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { ApiError } from "@/lib/api"
import { Activity, Screenshots } from "@/pages/activity"
import { SignIn, SignUp } from "@/pages/auth"
import { Insights, Visits } from "@/pages/insights"
import { Billing, Reports, Rules, Settings } from "@/pages/manage"
import { Overview } from "@/pages/overview"
import { People } from "@/pages/people"
import { PersonDetail } from "@/pages/person"
import { AuditLog, LegalEditor, PlatformOverview, PlatformSettings, Subscriptions } from "@/pages/admin"
import { Landing } from "@/pages/landing"
import { Legal, Pricing } from "@/pages/public"
import { Companies, CompanyPage } from "@/pages/super"
import { AppUpdates } from "@/pages/updates"

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Retry network hiccups, not refusals such as 401 or 404.
      retry: (failures, error) => failures < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
})

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/pricing" element={<Pricing />} />
            <Route path="/legal/:document" element={<Legal />} />
            <Route path="/signin" element={<SignIn />} />
            <Route path="/signup" element={<SignUp />} />
            <Route path="/app" element={<AppShell role="company" />}>
              <Route index element={<Overview />} />
              <Route path="people" element={<People />} />
              <Route path="people/:id" element={<PersonDetail />} />
              <Route path="activity" element={<Activity />} />
              <Route path="screenshots" element={<Screenshots />} />
              <Route path="rules" element={<Rules />} />
              <Route path="reports" element={<Reports />} />
              <Route path="billing" element={<Billing />} />
              <Route path="settings" element={<Settings />} />
            </Route>
            <Route path="/admin" element={<AppShell role="super" />}>
              <Route index element={<PlatformOverview />} />
              <Route path="insights" element={<Insights />} />
              <Route path="visits" element={<Visits />} />
              <Route path="companies" element={<Companies />} />
              <Route path="subscriptions" element={<Subscriptions />} />
              <Route path="legal" element={<LegalEditor />} />
              <Route path="updates" element={<AppUpdates />} />
              <Route path="audit" element={<AuditLog />} />
              <Route path="settings" element={<PlatformSettings />} />
              <Route path="companies/:id" element={<CompanyPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
        <Toaster richColors />
      </TooltipProvider>
    </QueryClientProvider>
  )
}
