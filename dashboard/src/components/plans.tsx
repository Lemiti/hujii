// Plan cards, the comparison table, the upgrade modal and the hooks that lock
// paid features.
import { useQuery } from "@tanstack/react-query"
import { Camera, Check, FileSpreadsheet, History, Lock, Minus, ShieldBan, Sparkles } from "lucide-react"
import { useEffect, useState, type ReactNode } from "react"
import { Link } from "react-router"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { api, getSession, UPGRADE_EVENT, type CompanyPlan } from "@/lib/api"
import { COMPARISON, PAID_PLANS, PLANS, type PlanId } from "@/lib/plans"
import { cn } from "@/lib/utils"

/** The signed-in company's plan. While loading, nothing is shown as locked. */
export function usePlan() {
  return useQuery({
    queryKey: ["plan"],
    queryFn: () => api<CompanyPlan>("/company/plan"),
    enabled: getSession()?.role === "company",
    staleTime: 30_000,
  })
}

/** Whether the platform charges yet. Assumed free until the server says otherwise. */
export function usePaidPlans() {
  return useQuery({
    queryKey: ["pricing"],
    queryFn: () => api<{ paid: boolean }>("/public/pricing"),
    staleTime: 30_000,
  }).data?.paid ?? false
}

export const FREE_NOTE = "Free during early access"

export function upgrade(reason?: string) {
  window.dispatchEvent(new CustomEvent(UPGRADE_EVENT, { detail: reason }))
}

export const Locked = () => <Lock className="size-3.5 opacity-70" aria-label="Paid plans only" />

const PERKS = [
  { icon: Camera, title: "Screenshots on demand", text: "And kept for up to 90 days" },
  { icon: FileSpreadsheet, title: "Excel, PDF and CSV", text: "Branded reports in one click" },
  { icon: History, title: "Full history", text: "Look back further than yesterday" },
  { icon: ShieldBan, title: "Your own block rules", text: "Close what distracts your team" },
]

/** Mounted once. Opens when anything asks for an upgrade. */
export function UpgradeDialog() {
  const [state, setState] = useState<{ open: boolean; reason?: string }>({ open: false })
  useEffect(() => {
    const open = (event: Event) => setState({ open: true, reason: (event as CustomEvent<string | undefined>).detail })
    window.addEventListener(UPGRADE_EVENT, open)
    return () => window.removeEventListener(UPGRADE_EVENT, open)
  }, [])
  const close = () => setState((current) => ({ ...current, open: false }))
  const paid = usePaidPlans()

  return (
    <Dialog open={state.open} onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto p-0 sm:max-w-2xl">
        <div className="relative overflow-hidden rounded-t-xl bg-deep px-6 py-8 text-white">
          <div aria-hidden="true" className="ring-spin absolute -top-24 -right-16 size-64 rounded-full border-[2rem] border-dashed border-white/10" />
          <span className="rise inline-grid size-12 place-items-center rounded-2xl bg-brand text-[#13201f]">
            <Sparkles className="size-6" />
          </span>
          <DialogTitle className="rise mt-4 text-2xl font-extrabold">Upgrade to see more of the day</DialogTitle>
          <DialogDescription className="mt-1 text-white/75">{state.reason ?? "Unlock everything Hujii can do for your company."}</DialogDescription>
        </div>
        <div className="space-y-5 p-6">
          <ul className="grid gap-3 sm:grid-cols-2">
            {PERKS.map(({ icon: Icon, title, text }, index) => (
              <li key={title} className="rise flex gap-3" style={{ animationDelay: `${index * 70}ms` }}>
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"><Icon className="size-4" /></span>
                <span><span className="block text-sm font-semibold">{title}</span><span className="text-xs text-muted-foreground">{text}</span></span>
              </li>
            ))}
          </ul>
          <ul className="grid gap-3 sm:grid-cols-3">
            {PAID_PLANS.map((plan) => (
              <li key={plan.id} className={cn("lift rounded-xl border p-4", plan.id === "business" && "border-primary ring-1 ring-primary")}>
                <p className="font-heading font-bold">{plan.name}</p>
                <p className="mt-1"><span className={cn("font-heading text-2xl font-extrabold", !paid && "text-muted-foreground line-through")}>{plan.etb.toLocaleString()}</span> <span className="text-xs text-muted-foreground">ETB / month</span></p>
                {!paid && <p className="text-xs font-semibold text-success">{FREE_NOTE}</p>}
                <p className="mt-2 text-xs text-muted-foreground">{plan.highlights[0]}. {plan.highlights[1]}.</p>
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={close}>Not now</Button>
            <Button asChild onClick={close}><Link to="/app/billing">Compare plans and upgrade</Link></Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function PlanCards({ current, action }: { current?: PlanId; action: (id: PlanId) => ReactNode }) {
  const paid = usePaidPlans()
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {PLANS.map((plan, index) => (
        <div
          key={plan.id}
          className={cn("rise lift relative flex flex-col rounded-2xl border bg-card p-5", plan.id === "business" && "border-primary ring-2 ring-primary")}
          style={{ animationDelay: `${index * 80}ms` }}
        >
          {plan.id === "business" && <span className="absolute -top-3 left-5 rounded-full bg-brand px-3 py-0.5 text-xs font-bold text-[#13201f]">Most popular</span>}
          <h2 className="text-lg font-bold">{plan.name}{current === plan.id && <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">Your plan</span>}</h2>
          <p className="text-sm text-muted-foreground">{plan.blurb}</p>
          <p className="mt-4"><span className={cn("font-heading text-4xl font-extrabold", !paid && plan.etb > 0 && "text-muted-foreground line-through")}>{plan.etb.toLocaleString()}</span> <span className="text-sm text-muted-foreground">ETB / month</span></p>
          {!paid && plan.etb > 0 && <p className="text-sm font-semibold text-success">{FREE_NOTE}</p>}
          <ul className="mt-4 mb-5 space-y-2 text-sm">
            {plan.highlights.map((item) => (
              <li key={item} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" /> {item}</li>
            ))}
          </ul>
          <div className="mt-auto space-y-2">{action(plan.id)}</div>
        </div>
      ))}
    </div>
  )
}

function Cell({ value }: { value: string | boolean }) {
  if (value === true) return <Check className="mx-auto size-5 text-success" aria-label="Included" />
  if (value === false) return <Minus className="mx-auto size-4 text-muted-foreground/50" aria-label="Not included" />
  return <span className="font-medium">{value}</span>
}

export function ComparisonTable({ current }: { current?: PlanId }) {
  const highlight = (index: number) => PLANS[index].id === (current ?? "business") && "bg-accent/50"
  return (
    <div className="overflow-x-auto rounded-2xl border bg-card">
      <table className="w-full min-w-[40rem] text-sm">
        <caption className="sr-only">What each plan includes</caption>
        <thead>
          <tr className="border-b">
            <th scope="col" className="sticky left-0 bg-card p-4 text-left font-heading">Compare plans</th>
            {PLANS.map((plan, index) => (
              <th key={plan.id} scope="col" className={cn("w-[16%] p-4 text-center font-heading", highlight(index))}>
                {plan.name}
                <span className="block text-xs font-normal text-muted-foreground">{plan.etb ? `${plan.etb.toLocaleString()} ETB` : "0 ETB"}</span>
              </th>
            ))}
          </tr>
        </thead>
        {COMPARISON.map((group) => (
          <tbody key={group.group}>
            <tr><th scope="colgroup" colSpan={5} className="bg-muted px-4 py-2 text-left text-xs font-bold tracking-widest text-primary uppercase">{group.group}</th></tr>
            {group.rows.map((row) => (
              <tr key={row.label} className="border-b last:border-0 hover:bg-muted/50">
                <th scope="row" className="sticky left-0 bg-card px-4 py-3 text-left font-normal">
                  {row.label}
                  {row.note && <span className="block text-xs text-muted-foreground">{row.note}</span>}
                </th>
                {row.values.map((value, index) => (
                  <td key={index} className={cn("px-3 py-3 text-center", highlight(index))}><Cell value={value} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  )
}
