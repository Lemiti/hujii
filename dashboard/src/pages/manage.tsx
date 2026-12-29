import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Download } from "lucide-react"
import { useState, type FormEvent } from "react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Confirm, DataTable, EmptyState, ErrorState, Loading, PageHeader, Pill } from "@/components/shared"
import { PLANS, api, query, type Category, type Me, type PersonTotal, type Report, type Rule, type Subscription } from "@/lib/api"
import { date, dayKey, dayRange, downloadCsv, duration, percent, tzOffset } from "@/lib/format"
import { ThemeSettings } from "@/components/theme-picker"
import { PersonSelect } from "./activity"
import { CategorySplit } from "./person"

/** Runs a write, refreshes what it changed, and reports failures. */
function useWrite(key: string, done?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ path, method, body }: { path: string; method: string; body?: unknown }) => api(path, method, body),
    onSuccess: () => {
      if (done) toast.success(done)
      queryClient.invalidateQueries({ queryKey: [key] })
    },
    onError: (error) => toast.error(error.message),
  })
}

// ── Block rules ──────────────────────────────────────────────────────────────

export function Rules() {
  const rules = useQuery({ queryKey: ["rules"], queryFn: () => api<Rule[]>("/company/blocklist") })
  const write = useWrite("rules")
  const [pattern, setPattern] = useState("")

  const columns: ColumnDef<Rule, any>[] = [
    { accessorKey: "pattern", header: "Text to match", cell: ({ row }) => <code className="rounded bg-muted px-2 py-1 font-mono text-xs">{row.original.pattern}</code> },
    {
      accessorKey: "is_active",
      header: "Status",
      cell: ({ row }) => (
        <label className="flex items-center gap-2 text-sm">
          <Switch
            checked={row.original.is_active}
            onCheckedChange={(is_active) => write.mutate({ path: `/company/blocklist/${row.original.id}`, method: "PATCH", body: { is_active } })}
          />
          {row.original.is_active ? "Active" : "Paused"}
        </label>
      ),
    },
    { accessorKey: "created_at", header: "Added", cell: ({ row }) => (row.original.created_at ? date(row.original.created_at) : "—") },
    {
      id: "delete",
      header: "",
      enableSorting: false,
      cell: ({ row }) => (
        <Button variant="outline" size="sm" className="text-destructive" onClick={() => write.mutate({ path: `/company/blocklist/${row.original.id}`, method: "DELETE" })}>
          Delete
        </Button>
      ),
    },
  ]

  return (
    <>
      <PageHeader title="Block rules" description="Matching apps are force-closed on every computer in this company. Unsaved work in them is lost." />
      <Card>
        <CardContent className="space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input aria-label="Text to block" placeholder="e.g. steam, discord" value={pattern} onChange={(event) => setPattern(event.target.value)} />
            <Confirm
              trigger={<Button disabled={pattern.trim().length < 3}>Add rule</Button>}
              title={`Block “${pattern.trim()}”?`}
              description="Any app whose name or window title contains this text is closed on all enrolled computers. A browser tab title can match, which closes the whole browser."
              action="Block it"
              onConfirm={() => {
                write.mutate({ path: "/company/blocklist", method: "POST", body: { pattern } })
                setPattern("")
              }}
            />
          </div>
          <p className="text-xs text-muted-foreground">At least 3 characters. Matches any window title or app name containing the text.</p>
        </CardContent>
      </Card>
      {rules.isError ? (
        <ErrorState error={rules.error} />
      ) : !rules.data ? (
        <Loading />
      ) : (
        <DataTable data={rules.data} columns={columns} empty={<EmptyState title="Nothing is blocked" />} />
      )}
    </>
  )
}

// ── Reports ──────────────────────────────────────────────────────────────────

const personColumns: ColumnDef<PersonTotal, any>[] = [
  { accessorKey: "name", header: "Person", cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
  { accessorKey: "active_seconds", header: "Active time", cell: ({ row }) => duration(row.original.active_seconds) },
  {
    id: "score",
    header: "Active share",
    accessorFn: (row) => percent(row.active_seconds, row.active_seconds + row.idle_seconds),
    cell: ({ getValue }) => <Pill tone={getValue() >= 75 ? "success" : getValue() >= 60 ? "info" : "warning"}>{getValue()}%</Pill>,
  },
  { accessorKey: "screenshots", header: "Screenshots" },
  { accessorKey: "block_events", header: "Block events" },
]

export function Reports() {
  const [days, setDays] = useState("7")
  const [person, setPerson] = useState("")
  const report = useQuery({
    queryKey: ["reports", person, dayKey(), Number(days)],
    queryFn: () => api<Report>(`/company/reports${query({ ...dayRange(dayKey(), Number(days)), employee_id: person, tz_offset: tzOffset() })}`),
    refetchInterval: 30_000,
  })

  const chart = (report.data?.days ?? []).map((day) => ({
    day: new Date(`${day.day}T12:00:00`).toLocaleDateString([], { month: "short", day: "numeric" }),
    active: +(day.active_seconds / 3600).toFixed(2),
    idle: +(day.idle_seconds / 3600).toFixed(2),
  }))

  const exportCsv = () =>
    downloadCsv(`hujii-report-${dayKey()}.csv`, [
      ["Person", "Active minutes", "Idle minutes", "Screenshots", "Block events"],
      ...(report.data?.people ?? []).map((row) => [row.name, Math.round(row.active_seconds / 60), Math.round(row.idle_seconds / 60), row.screenshots, row.block_events]),
    ])

  return (
    <>
      <PageHeader title="Reports">
        <Select value={days} onValueChange={setDays}>
          <SelectTrigger className="w-full sm:w-36" aria-label="Period"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="1">Today</SelectItem>
            <SelectItem value="7">Last 7 days</SelectItem>
            <SelectItem value="30">Last 30 days</SelectItem>
          </SelectContent>
        </Select>
        <PersonSelect value={person} onChange={setPerson} />
        <Button variant="outline" onClick={exportCsv} disabled={!report.data}><Download /> Export CSV</Button>
      </PageHeader>
      {report.isError ? (
        <ErrorState error={report.error} />
      ) : !report.data ? (
        <Loading />
      ) : (
        <>
          <Card>
            <CardHeader><CardTitle>Hours per day</CardTitle></CardHeader>
            <CardContent>
              {chart.length ? (
                <ChartContainer config={{ active: { label: "Active", color: "var(--chart-1)" }, idle: { label: "Idle", color: "var(--chart-4)" } }} className="h-72 w-full">
                  <BarChart data={chart}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="day" tickLine={false} axisLine={false} />
                    <YAxis unit="h" width={36} tickLine={false} axisLine={false} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Bar isAnimationActive={false} dataKey="active" stackId="time" fill="var(--color-active)" maxBarSize={56} />
                    <Bar isAnimationActive={false} dataKey="idle" stackId="time" fill="var(--color-idle)" radius={[4, 4, 0, 0]} maxBarSize={56} />
                  </BarChart>
                </ChartContainer>
              ) : (
                <p className="text-sm text-muted-foreground">No activity in this period.</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Time by app category</CardTitle></CardHeader>
            <CardContent><CategorySplit apps={report.data.apps} /></CardContent>
          </Card>
          <DataTable data={report.data.people} columns={personColumns} empty={<EmptyState title="No people yet" />} />
        </>
      )}
    </>
  )
}

// ── Billing ──────────────────────────────────────────────────────────────────

export function Billing() {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/company/me") })
  const subscription = useQuery({ queryKey: ["subscription"], queryFn: () => api<Subscription | null>("/company/billing/subscription") })
  const checkout = useMutation({
    mutationFn: (body: { provider: string; plan: string }) => api<{ checkout_url: string }>("/company/billing/checkout", "POST", body),
    onSuccess: ({ checkout_url }) => window.location.assign(checkout_url),
    onError: (error) => toast.error(error.message),
  })

  return (
    <>
      <PageHeader title="Billing" />
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 text-sm">
          <span>Account status</span>
          <Pill tone={me.data?.company_status === "active" ? "success" : "warning"}>{me.data?.company_status ?? "…"}</Pill>
          <span className="text-muted-foreground">
            {subscription.data
              ? `${subscription.data.plan} plan via ${subscription.data.provider}: ${subscription.data.status}`
              : "No payments yet."}
          </span>
        </CardContent>
      </Card>
      <div className="grid gap-4 md:grid-cols-3">
        {PLANS.map((plan) => (
          <Card key={plan.id}>
            <CardHeader>
              <CardTitle>{plan.name}</CardTitle>
              <CardDescription>{plan.blurb}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="font-heading text-2xl font-bold">{plan.etb.toLocaleString()} <span className="text-sm font-normal text-muted-foreground">ETB / month</span></p>
              <Button className="w-full" disabled={checkout.isPending} onClick={() => checkout.mutate({ provider: "chapa", plan: plan.id })}>Pay with Chapa</Button>
              <Button variant="outline" className="w-full" disabled={checkout.isPending} onClick={() => checkout.mutate({ provider: "santimpay", plan: plan.id })}>Pay with SantimPay</Button>
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Payments need the provider's secret key in the server settings.</p>
    </>
  )
}

// ── Settings ─────────────────────────────────────────────────────────────────

function CategorySelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-40" aria-label="Category"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="productive">Productive</SelectItem>
        <SelectItem value="neutral">Neutral</SelectItem>
        <SelectItem value="unproductive">Unproductive</SelectItem>
      </SelectContent>
    </Select>
  )
}

export function Settings() {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/company/me") })
  const categories = useQuery({ queryKey: ["categories"], queryFn: () => api<Category[]>("/company/categories") })
  const saveName = useWrite("me", "Company name saved")
  const savePassword = useWrite("me", "Password changed")
  const saveCategory = useWrite("categories")
  const [pattern, setPattern] = useState("")
  const [classification, setClassification] = useState("productive")

  const submit = (event: FormEvent<HTMLFormElement>, mutation: ReturnType<typeof useWrite>, path: string, method: string) => {
    event.preventDefault()
    const form = event.currentTarget
    mutation.mutate({ path, method, body: Object.fromEntries(new FormData(form)) }, { onSuccess: () => method === "POST" && form.reset() })
  }

  if (!me.data) return <Loading />

  return (
    <>
      <PageHeader title="Settings" />
      <Card>
        <CardHeader>
          <CardTitle>Theme</CardTitle>
          <CardDescription>Saved in this browser only.</CardDescription>
        </CardHeader>
        <CardContent><ThemeSettings /></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Company</CardTitle></CardHeader>
        <CardContent>
          <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => submit(event, saveName, "/company/settings", "PATCH")}>
            <div className="w-full space-y-2 sm:w-auto">
              <Label htmlFor="company_name">Company name</Label>
              <Input id="company_name" name="company_name" className="w-full sm:w-72" defaultValue={me.data.company_name} required />
            </div>
            <Button>Save</Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Productivity categories</CardTitle>
          <CardDescription>How apps whose name or title contains the text are counted.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              saveCategory.mutate({ path: "/company/categories", method: "POST", body: { pattern, classification } })
              setPattern("")
            }}
          >
            <Input className="w-full sm:w-64" aria-label="App name" placeholder="App or title text" value={pattern} onChange={(event) => setPattern(event.target.value)} minLength={3} required />
            <CategorySelect value={classification} onChange={setClassification} />
            <Button variant="outline">Add</Button>
          </form>
          <ul className="divide-y">
            {categories.data?.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-3 py-2">
                <code className="rounded bg-muted px-2 py-1 font-mono text-xs">{item.pattern}</code>
                {item.is_default && <span className="text-xs text-muted-foreground">default</span>}
                <span className="ml-auto" />
                <CategorySelect value={item.classification} onChange={(next) => saveCategory.mutate({ path: "/company/categories", method: "POST", body: { pattern: item.pattern, classification: next } })} />
                <Button size="sm" variant="ghost" disabled={item.is_default} onClick={() => saveCategory.mutate({ path: `/company/categories/${item.id}`, method: "DELETE" })}>Reset</Button>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Change password</CardTitle></CardHeader>
        <CardContent>
          <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => submit(event, savePassword, "/company/password", "POST")}>
            <div className="w-full space-y-2 sm:w-auto">
              <Label htmlFor="current_password">Current password</Label>
              <Input id="current_password" name="current_password" type="password" autoComplete="current-password" required />
            </div>
            <div className="w-full space-y-2 sm:w-auto">
              <Label htmlFor="new_password">New password</Label>
              <Input id="new_password" name="new_password" type="password" autoComplete="new-password" minLength={8} required />
            </div>
            <Button>Change</Button>
          </form>
        </CardContent>
      </Card>
    </>
  )
}
