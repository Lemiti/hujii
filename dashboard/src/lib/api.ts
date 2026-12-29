export const API_BASE = `${import.meta.env.VITE_API_URL ?? "http://localhost:8080"}/api/v1`

export type Role = "company" | "super"
export type Session = { token: string; role: Role }

const KEY = "hujii.session"

export function getSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null")
  } catch {
    return null
  }
}

export function setSession(session: Session | null) {
  if (session) localStorage.setItem(KEY, JSON.stringify(session))
  else localStorage.removeItem(KEY)
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function request(path: string, init: RequestInit = {}) {
  const session = getSession()
  const headers = new Headers(init.headers)
  if (init.body) headers.set("Content-Type", "application/json")
  if (session) headers.set("Authorization", `Bearer ${session.token}`)

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers })
  } catch {
    throw new ApiError("Can't reach the Hujii server. Check that the backend is running.", 0)
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null)
    // An expired session on a protected call sends the user back to sign in.
    if (response.status === 401 && session && !path.endsWith("/login")) {
      setSession(null)
      window.location.assign("/signin")
    }
    // Something the person tried to do needs a paid plan.
    if (response.status === 402 && (init.method ?? "GET") !== "GET") {
      window.dispatchEvent(new CustomEvent(UPGRADE_EVENT, { detail: body?.message }))
    }
    throw new ApiError(body?.message ?? `Request failed (${response.status})`, response.status)
  }
  return response
}

export async function api<T = void>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await request(path, { method, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}

export async function apiBlob(path: string) {
  return (await request(path)).blob()
}

export function query(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ""
}

// ── Response shapes (mirror the Rust structs) ──────────────────────────────

export type Me = {
  email: string
  role: string
  company_name: string
  company_slug: string
  company_status: string
}

export type Person = {
  id: string
  name: string
  email: string | null
  status: string
  device_id: string | null
  hostname: string | null
  os: string | null
  last_seen: string | null
  current_app: string | null
  idle: boolean
}

export type Classification = "productive" | "neutral" | "unproductive"
export type AppUsage = { app: string; seconds: number; classification: Classification }

export type Overview = {
  counts: {
    people: number
    computers: number
    online: number
    offline_over_day: number
    blocked_today: number
    active_rules: number
  }
  hours: { hour: string; computers: number }[]
  apps: AppUsage[]
}

export type DayTotal = { day: string; active_seconds: number; idle_seconds: number }
export type PersonTotal = {
  id: string
  name: string
  active_seconds: number
  idle_seconds: number
  keystrokes: number
  clicks: number
  screenshots: number
  block_events: number
}
export type Report = { days: DayTotal[]; people: PersonTotal[]; apps: AppUsage[] }

export type ActivityRow = {
  id: number
  device_id: string
  employee_name: string
  window_title: string
  executable_name: string
  recorded_at: string
}

export type Screenshot = {
  id: string
  device_id: string
  employee_name: string
  hostname: string | null
  url: string
  trigger: "interval" | "on_demand" | "blocklist"
  taken_at: string
}

export type Rule = { id: string; pattern: string; is_active: boolean; created_at: string | null }
export type Category = { id: string; pattern: string; classification: Classification; is_default: boolean }
export type Subscription = { provider: string; status: string; plan: string; current_period_end: string | null }

export type CompanySummary = {
  id: string
  name: string
  slug: string
  status: "trial" | "active" | "suspended"
  created_at: string
  employee_count: number
  device_count: number
  last_activity: string | null
  plan: string | null
}

export type CompanyDetail = {
  company: { id: string; name: string; slug: string; status: string; created_at: string }
  admins: string[]
  admin_count: number
  employee_count: number
  device_count: number
  screenshot_count_this_month: number
}

export type LegalDocument = { slug: string; title: string; body: string; version: number; updated_at: string }

export type PlatformStats = {
  totals: { companies: number; suspended: number; people: number; computers: number; online: number; screenshots_this_month: number }
  signups: { day: string; companies: number }[]
  services: { database: boolean; cloudinary: boolean; chapa: boolean; santimpay: boolean }
}
export type SubscriptionRow = {
  id: string
  company_id: string
  company_name: string
  provider: string
  status: string
  plan: string
  current_period_end: string | null
  created_at: string
}
export type OperatorSettings = { operator_name: string; contact_email: string; contact_address: string }
export type PlatformAdmin = { id: string; email: string; created_at: string; you: boolean }
export type AuditEntry = { id: number; actor_email: string; action: string; target: string; created_at: string }

export type CompanyPlan = {
  id: "free" | "starter" | "business" | "enterprise"
  name: string
  price_etb: number
  max_computers: number | null
  retention_hours: number
  blocked_retention_hours: number
  on_demand: boolean
  exports: boolean
  long_reports: boolean
  custom_rules: boolean
  computers: number
  renews_at: string | null
}

export type InsightReport = {
  days: number
  kpis: { label: string; value: number; previous: number | null }[]
  series: { label: string; points: { day: string; value: number }[] }[]
  breakdowns: { title: string; rows: { label: string; value: number }[] }[]
}

/** Fired when an action needs a paid plan; the upgrade modal listens. */
export const UPGRADE_EVENT = "hujii:upgrade"
