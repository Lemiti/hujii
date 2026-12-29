// Platform-admin pages: overview, subscriptions, legal pages, audit log, settings.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { ExternalLink, Trash2 } from "lucide-react"
import { useState, type FormEvent } from "react"
import { Link } from "react-router"
import { toast } from "sonner"

import { Markdown } from "@/components/markdown"
import { usePaidPlans } from "@/components/plans"
import { Confirm, DataTable, EmptyState, ErrorState, Filter, Loading, PageHeader, Pill, Stat } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  api,
  type AuditEntry,
  type LegalDocument,
  type OperatorSettings,
  type PlatformAdmin,
  type PlatformStats,
  type SubscriptionRow,
} from "@/lib/api"
import { ago, date } from "@/lib/format"

const formValues = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault()
  return Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
}

export function Field({ label, ...props }: { label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={props.name}>{label}</Label>
      <Input id={props.name} {...props} />
    </div>
  )
}

// ── Overview ────────────────────────────────────────────────────────────────

export function PlatformOverview() {
  const stats = useQuery({ queryKey: ["platform-stats"], queryFn: () => api<PlatformStats>("/super/stats"), refetchInterval: 15_000 })
  if (stats.isError) return <ErrorState error={stats.error} retry={() => stats.refetch()} />
  if (!stats.data) return <Loading />
  const { totals, signups, services } = stats.data
  const most = Math.max(1, ...signups.map((day) => day.companies))

  return (
    <>
      <PageHeader title="Platform overview" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <Stat label="Companies" value={totals.companies} hint={`${totals.suspended} suspended`} />
        <Stat label="People" value={totals.people} />
        <Stat label="Computers" value={totals.computers} hint={`${totals.online} online now`} />
        <Stat label="Screenshots this month" value={totals.screenshots_this_month} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardContent>
            <h2 className="font-bold">Sign-ups, last 30 days</h2>
            {signups.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">No new companies in this period.</p>
            ) : (
              <ul className="mt-4 space-y-2 text-sm">
                {signups.map((day) => (
                  <li key={day.day} className="flex items-center gap-3">
                    <span className="w-28 shrink-0 text-muted-foreground">{date(day.day)}</span>
                    <span className="h-3 rounded bg-primary" style={{ width: `${(day.companies / most) * 60}%` }} />
                    <span className="tabular-nums">{day.companies}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <h2 className="font-bold">Services</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {(Object.entries(services) as [string, boolean][]).map(([name, ready]) => (
                <li key={name} className="flex items-center justify-between capitalize">
                  {name}
                  <Pill tone={ready ? "success" : "muted"}>{ready ? "Configured" : "Not set up"}</Pill>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">“Configured” means a key is present, not that the provider has accepted it.</p>
          </CardContent>
        </Card>
      </div>
    </>
  )
}

// ── Subscriptions ───────────────────────────────────────────────────────────

const subscriptionColumns: ColumnDef<SubscriptionRow, any>[] = [
  { accessorKey: "company_name", header: "Company", cell: ({ row }) => <Link className="font-medium hover:underline" to={`/admin/companies/${row.original.company_id}`}>{row.original.company_name}</Link> },
  { accessorKey: "plan", header: "Plan" },
  { accessorKey: "status", header: "Status", cell: ({ row }) => <Pill tone={row.original.status === "active" ? "success" : row.original.status === "pending" ? "warning" : "muted"}>{row.original.status}</Pill> },
  { accessorKey: "provider", header: "Paid via" },
  { accessorKey: "created_at", header: "Started", cell: ({ row }) => date(row.original.created_at) },
  { accessorFn: (row) => row.current_period_end ?? "", id: "end", header: "Period ends", cell: ({ row }) => (row.original.current_period_end ? date(row.original.current_period_end) : "—") },
]

export function Subscriptions() {
  const [status, setStatus] = useState<"all" | "active" | "pending" | "canceled">("all")
  const rows = useQuery({ queryKey: ["subscriptions"], queryFn: () => api<SubscriptionRow[]>("/super/subscriptions") })
  if (rows.isError) return <ErrorState error={rows.error} retry={() => rows.refetch()} />
  if (!rows.data) return <Loading />
  return (
    <>
      <PageHeader title="Subscriptions" description="To grant or end a plan by hand, open the company and edit it." />
      <Filter value={status} onChange={setStatus} options={[{ value: "all", label: "All" }, { value: "active", label: "Active" }, { value: "pending", label: "Pending" }, { value: "canceled", label: "Canceled" }]} />
      <DataTable
        data={rows.data.filter((row) => status === "all" || row.status === status)}
        columns={subscriptionColumns}
        empty={<EmptyState title="No subscriptions to show" />}
      />
    </>
  )
}

// ── Legal pages ─────────────────────────────────────────────────────────────

const PAGES = [{ value: "terms", label: "Terms" }, { value: "privacy", label: "Privacy" }, { value: "eula", label: "EULA" }] as const

export function LegalEditor() {
  const [slug, setSlug] = useState<(typeof PAGES)[number]["value"]>("terms")
  const page = useQuery({ queryKey: ["legal-source", slug], queryFn: () => api<LegalDocument>(`/super/legal/${slug}`), refetchOnWindowFocus: false })
  return (
    <>
      <PageHeader title="Legal pages" description="Changes are public as soon as you save.">
        <Button asChild variant="outline">
          <a href={`/legal/${slug}`} target="_blank" rel="noreferrer"><ExternalLink /> View public page</a>
        </Button>
      </PageHeader>
      <Filter value={slug} onChange={setSlug} options={[...PAGES]} />
      {page.isError ? <ErrorState error={page.error} /> : !page.data ? <Loading /> : <Editor key={`${slug}-${page.data.version}`} page={page.data} />}
    </>
  )
}

function Editor({ page }: { page: LegalDocument }) {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState(page.title)
  const [body, setBody] = useState(page.body)
  const [view, setView] = useState<"write" | "preview">("write")
  const dirty = title !== page.title || body !== page.body
  const save = useMutation({
    mutationFn: () => api(`/super/legal/${page.slug}`, "PUT", { title, body }),
    onSuccess: () => {
      toast.success("Published")
      queryClient.invalidateQueries({ queryKey: ["legal-source", page.slug] })
      queryClient.invalidateQueries({ queryKey: ["legal", page.slug] })
    },
    onError: (error) => toast.error(error.message),
  })

  return (
    <Card>
      <CardContent className="space-y-4">
        <Field label="Title" name="title" value={title} onChange={(event) => setTitle(event.target.value)} />
        <Filter value={view} onChange={setView} options={[{ value: "write", label: "Write" }, { value: "preview", label: "Preview" }]} />
        {view === "write" ? (
          <Textarea aria-label="Page text" className="min-h-[55svh] font-mono" value={body} onChange={(event) => setBody(event.target.value)} />
        ) : (
          <div className="max-w-2xl"><Markdown body={body} /></div>
        )}
        <p className="text-xs text-muted-foreground">
          Use “## ” for headings, “- ” for lists and **bold**. {"{{operator}}"}, {"{{contact}}"} and {"{{address}}"} are filled in from Settings.
        </p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-muted-foreground">Version {page.version}, saved {date(page.updated_at)}</span>
          <Confirm
            trigger={<Button disabled={!dirty || save.isPending}>Publish changes</Button>}
            title={`Publish a new version of “${page.title}”?`}
            description="Everyone sees the new text immediately. If the change is material, tell your customers."
            action="Publish"
            onConfirm={() => save.mutate()}
          />
        </div>
      </CardContent>
    </Card>
  )
}

// ── Audit log ───────────────────────────────────────────────────────────────

const auditColumns: ColumnDef<AuditEntry, any>[] = [
  { accessorKey: "created_at", header: "When", cell: ({ row }) => <span title={new Date(row.original.created_at).toLocaleString()}>{ago(row.original.created_at)}</span> },
  { accessorKey: "actor_email", header: "Who" },
  { accessorKey: "action", header: "Action", cell: ({ row }) => <Pill tone={/delete|remove|suspend|withdraw/.test(row.original.action) ? "danger" : "info"}>{row.original.action}</Pill> },
  { accessorKey: "target", header: "On" },
]

export function AuditLog() {
  const [search, setSearch] = useState("")
  const rows = useQuery({ queryKey: ["audit"], queryFn: () => api<AuditEntry[]>("/super/audit"), refetchOnMount: "always" })
  if (rows.isError) return <ErrorState error={rows.error} retry={() => rows.refetch()} />
  if (!rows.data) return <Loading />
  return (
    <>
      <PageHeader title="Audit log" description="The latest 300 administrator actions." />
      <Input className="w-full sm:max-w-xs" placeholder="Search actions" value={search} onChange={(event) => setSearch(event.target.value)} />
      <DataTable data={rows.data} columns={auditColumns} search={search} empty={<EmptyState title="Nothing recorded yet" />} />
    </>
  )
}

// ── Pricing switch ──────────────────────────────────────────────────────────

function PricingSwitch() {
  const queryClient = useQueryClient()
  const paid = usePaidPlans()
  const save = useMutation({
    mutationFn: (next: boolean) => api("/super/pricing", "PUT", { paid: next }),
    onSuccess: () => {
      toast.success("Pricing updated")
      queryClient.invalidateQueries({ queryKey: ["pricing"] })
      queryClient.invalidateQueries({ queryKey: ["subscriptions"] })
    },
    onError: (error) => toast.error(error.message),
  })

  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold">Paid plans</h2>
          <Confirm
            trigger={<Switch aria-label="Charge for paid plans" checked={paid} disabled={save.isPending} />}
            title={paid ? "Make all plans free?" : "Start charging for paid plans?"}
            description={paid
              ? "Any company can start any plan without paying."
              : "New upgrades need a payment. Plans started free stay active for 30 more days, so check the payment keys are set up first."}
            action={paid ? "Make free" : "Start charging"}
            onConfirm={() => save.mutate(!paid)}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          {paid
            ? "Companies pay through Chapa or SantimPay to start a paid plan."
            : "Early access: companies start any plan at no cost. Turn charging on when you are ready."}
        </p>
      </CardContent>
    </Card>
  )
}

// ── Settings: operator details, administrators, own password ────────────────

export function PlatformSettings() {
  const queryClient = useQueryClient()
  const operator = useQuery({ queryKey: ["operator"], queryFn: () => api<OperatorSettings>("/super/settings") })
  const admins = useQuery({ queryKey: ["platform-admins"], queryFn: () => api<PlatformAdmin[]>("/super/admins") })
  const send = useMutation({
    mutationFn: (request: { path: string; method: string; body?: unknown; done: string; form?: HTMLFormElement }) =>
      api(request.path, request.method, request.body),
    onSuccess: (_, request) => {
      toast.success(request.done)
      request.form?.reset()
      queryClient.invalidateQueries({ queryKey: ["platform-admins"] })
      queryClient.invalidateQueries({ queryKey: ["operator"] })
      queryClient.invalidateQueries({ queryKey: ["legal"] })
    },
    onError: (error) => toast.error(error.message),
  })

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <PricingSwitch />

        <Card>
          <CardContent>
            <h2 className="font-bold">Operator details</h2>
            <p className="mt-1 text-sm text-muted-foreground">Shown in the legal pages. Add a contact email people can really reach.</p>
            {operator.isError ? <ErrorState error={operator.error} /> : !operator.data ? <Loading rows={3} /> : (
              <form
                className="mt-4 space-y-3"
                onSubmit={(event) => send.mutate({ path: "/super/settings", method: "PUT", body: formValues(event), done: "Saved" })}
              >
                <Field label="Legal name" name="operator_name" defaultValue={operator.data.operator_name} required />
                <Field label="Contact email" name="contact_email" type="email" defaultValue={operator.data.contact_email} />
                <Field label="Postal address" name="contact_address" defaultValue={operator.data.contact_address} />
                <Button type="submit" disabled={send.isPending}>Save</Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <h2 className="font-bold">Platform administrators</h2>
            {admins.isError ? <ErrorState error={admins.error} /> : !admins.data ? <Loading rows={2} /> : (
              <ul className="mt-3 divide-y text-sm">
                {admins.data.map((admin) => (
                  <li key={admin.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 break-all">{admin.email}</span>
                    {admin.you ? <Pill tone="info">You</Pill> : (
                      <Confirm
                        trigger={<Button size="icon" variant="ghost" aria-label={`Remove ${admin.email}`}><Trash2 /></Button>}
                        title={`Remove ${admin.email}?`}
                        description="They are signed out and can no longer use the platform console."
                        action="Remove"
                        onConfirm={() => send.mutate({ path: `/super/admins/${admin.id}`, method: "DELETE", done: "Administrator removed" })}
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
            <form
              className="mt-4 space-y-3 border-t pt-4"
              onSubmit={(event) => {
                const form = event.currentTarget
                send.mutate({ path: "/super/admins", method: "POST", body: formValues(event), done: "Administrator added", form })
              }}
            >
              <Field label="New administrator email" name="email" type="email" required />
              <Field label="Temporary password" name="password" type="password" minLength={8} autoComplete="new-password" required />
              <Button type="submit" variant="outline" disabled={send.isPending}>Add administrator</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <h2 className="font-bold">Your password</h2>
            <form
              className="mt-4 space-y-3"
              onSubmit={(event) => {
                const form = event.currentTarget
                send.mutate({ path: "/super/password", method: "POST", body: formValues(event), done: "Password changed", form })
              }}
            >
              <Field label="Current password" name="current_password" type="password" autoComplete="current-password" required />
              <Field label="New password" name="new_password" type="password" minLength={8} autoComplete="new-password" required />
              <Button type="submit" disabled={send.isPending}>Change password</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  )
}
