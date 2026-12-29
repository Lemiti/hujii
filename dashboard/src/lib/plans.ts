// What each plan includes, as shown to customers. The server enforces the same
// rules in backend/src/plans.rs: change both together.

export type PlanId = "free" | "starter" | "business" | "enterprise"

export type Plan = { id: PlanId; name: string; etb: number; blurb: string; highlights: string[] }

export const PLANS: Plan[] = [
  { id: "free", name: "Free", etb: 0, blurb: "Try it on a few computers", highlights: ["Up to 3 computers", "Screenshots kept 5 hours", "Today and yesterday"] },
  { id: "starter", name: "Starter", etb: 1500, blurb: "For a small team", highlights: ["Up to 15 computers", "Screenshots kept 7 days", "Exports and custom rules"] },
  { id: "business", name: "Business", etb: 4500, blurb: "For a growing company", highlights: ["Up to 50 computers", "Screenshots kept 30 days", "Exports and custom rules"] },
  { id: "enterprise", name: "Enterprise", etb: 12000, blurb: "For large organisations", highlights: ["Unlimited computers", "Screenshots kept 90 days", "Exports and custom rules"] },
]

export const PAID_PLANS = PLANS.filter((plan) => plan.etb > 0)

/** `true` and `false` draw as a tick and a dash. */
type Value = string | boolean

export const COMPARISON: { group: string; rows: { label: string; note?: string; values: [Value, Value, Value, Value] }[] }[] = [
  {
    group: "Computers and people",
    rows: [
      { label: "Enrolled computers", values: ["3", "15", "50", "Unlimited"] },
      { label: "Live online and idle status", values: [true, true, true, true] },
    ],
  },
  {
    group: "Screenshots",
    rows: [
      { label: "Routine screenshots", note: "About every 5 minutes while someone is working", values: [true, true, true, true] },
      { label: "Screenshot on demand", values: [false, true, true, true] },
      { label: "Routine and on-demand kept for", note: "Then permanently deleted", values: ["5 hours", "7 days", "30 days", "90 days"] },
      { label: "Blocked-app screenshots kept for", values: ["24 hours", "7 days", "30 days", "90 days"] },
    ],
  },
  {
    group: "Activity and reports",
    rows: [
      { label: "Apps, window titles and active time", values: [true, true, true, true] },
      { label: "History you can view", values: ["Today and yesterday", "Everything", "Everything", "Everything"] },
      { label: "Excel export", values: [false, true, true, true] },
      { label: "Branded PDF export", values: [false, true, true, true] },
      { label: "CSV export", values: [false, true, true, true] },
    ],
  },
  {
    group: "Focus",
    rows: [
      { label: "Default block rules", note: "TikTok, Netflix and Facebook", values: [true, true, true, true] },
      { label: "Your own block rules", values: [false, true, true, true] },
      { label: "Productivity categories", values: [true, true, true, true] },
    ],
  },
]
