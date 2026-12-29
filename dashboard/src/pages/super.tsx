import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Plus } from "lucide-react"
import { useState, type ReactNode } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Confirm, DataTable, EmptyState, ErrorState, Filter, Loading, PageHeader, Pill, Stat } from "@/components/shared"
import { api, type CompanyDetail, type CompanySummary } from "@/lib/api"
import { ago, date } from "@/lib/format"
import { ExportMenu } from "@/components/export-menu"
import type { ExportReport } from "@/lib/export"
import { Field } from "@/pages/admin"

const TONE = { active: "success", trial: "warning", suspended: "danger" } as const

const Status = ({ value }: { value: string }) => <Pill tone={TONE[value as keyof typeof TONE] ?? "muted"}>{value === "trial" ? "free" : value}</Pill>

const columns: ColumnDef<CompanySummary, any>[] = [
  { accessorKey: "name", header: "Company", cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
  { accessorKey: "status", header: "Status", cell: ({ row }) => <Status value={row.original.status} /> },
  { accessorFn: (row) => row.plan ?? "", id: "plan", header: "Plan", cell: ({ row }) => row.original.plan ?? "—" },
  { accessorKey: "employee_count", header: "People" },
  { accessorKey: "device_count", header: "Computers" },
  { accessorKey: "created_at", header: "Signed up", cell: ({ row }) => date(row.original.created_at) },
  { accessorFn: (row) => row.last_activity ?? "", id: "activity", header: "Last activity", cell: ({ row }) => ago(row.original.last_activity) },
]

const companyReport = (rows: CompanySummary[]): ExportReport => ({
  title: "Companies",
  subtitle: "Every company on the platform",
  file: "companies",
  summary: [["Companies", String(rows.length)], ["Computers", String(rows.reduce((n, row) => n + row.device_count, 0))]],
  sheets: [{
    name: "Companies",
    columns: [
      { key: "name", header: "Company", width: 28 },
      { key: "status", header: "Status" },
      { key: "plan", header: "Plan" },
      { key: "people", header: "People", kind: "number", total: true },
      { key: "computers", header: "Computers", kind: "number", total: true },
      { key: "signed", header: "Signed up", kind: "date" },
      { key: "last", header: "Last activity", kind: "datetime" },
    ],
    rows: rows.map((row) => ({ name: row.name, status: row.status === "trial" ? "free" : row.status, plan: row.plan ?? "free", people: row.employee_count, computers: row.device_count, signed: new Date(row.created_at), last: row.last_activity ? new Date(row.last_activity) : null })),
  }],
})

export function Companies() {
  const navigate = useNavigate()
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState<"all" | CompanySummary["status"]>("all")
  const companies = useQuery({ queryKey: ["companies"], queryFn: () => api<CompanySummary[]>("/super/companies"), refetchInterval: 15_000 })

  if (companies.isError) return <ErrorState error={companies.error} retry={() => companies.refetch()} />
  if (!companies.data) return <Loading />
  const count = (value: string) => companies.data.filter((company) => company.status === value).length

  return (
    <>
      <PageHeader title="Companies">
        <ExportMenu report={() => companyReport(companies.data)} />
        <NewCompany />
      </PageHeader>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Total companies" value={companies.data.length} />
        <Stat label="Active" value={count("active")} />
        <Stat label="Free" value={count("trial")} />
        <Stat label="Suspended" value={count("suspended")} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input className="w-full sm:max-w-xs" placeholder="Search companies" value={search} onChange={(event) => setSearch(event.target.value)} />
        <Filter
          value={status}
          onChange={setStatus}
          options={[{ value: "all", label: "All" }, { value: "trial", label: "Free" }, { value: "active", label: "Active" }, { value: "suspended", label: "Suspended" }]}
        />
      </div>
      <DataTable
        data={companies.data.filter((company) => status === "all" || company.status === status)}
        columns={columns}
        search={search}
        onRowClick={(company) => navigate(`/admin/companies/${company.id}`)}
        empty={<EmptyState title="No companies to show" />}
      />
    </>
  )
}

/** A dialog holding a form; `submit` receives the field values. */
function FormDialog({
  trigger,
  title,
  description,
  action,
  submit,
  children,
}: {
  trigger: ReactNode
  title: string
  description: string
  action: string
  submit: (values: Record<string, string>) => Promise<unknown>
  children: ReactNode
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const send = useMutation({
    mutationFn: submit,
    onSuccess: () => {
      setOpen(false)
      toast.success("Saved")
      for (const key of ["companies", "company", "subscriptions", "platform-stats"]) {
        queryClient.invalidateQueries({ queryKey: [key] })
      }
    },
    onError: (error) => toast.error(error.message),
  })
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            send.mutate(Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>)
          }}
        >
          {children}
          <Button type="submit" className="w-full" disabled={send.isPending}>{action}</Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** A native select: enough for a handful of fixed choices. */
function Choice({ label, name, defaultValue, options }: { label: string; name: string; defaultValue: string; options: string[] }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <select id={name} name={name} defaultValue={defaultValue} className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm capitalize">
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </div>
  )
}

function NewCompany() {
  return (
    <FormDialog
      trigger={<Button><Plus /> New company</Button>}
      title="New company"
      description="Creates a trial company with its owner account. Give the owner the password privately."
      action="Create company"
      submit={(values) => api("/super/companies", "POST", values)}
    >
      <Field label="Company name" name="company_name" required />
      <Field label="Owner email" name="email" type="email" required />
      <Field label="Temporary password" name="password" type="password" minLength={8} autoComplete="new-password" required />
    </FormDialog>
  )
}

export function CompanyPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const detail = useQuery({ queryKey: ["company", id], queryFn: () => api<CompanyDetail>(`/super/companies/${id}`) })
  const change = useMutation({
    mutationFn: (action: "suspend" | "reactivate") => api(`/super/companies/${id}/${action}`, "POST"),
    onSuccess: () => {
      toast.success("Company updated")
      queryClient.invalidateQueries({ queryKey: ["company", id] })
      queryClient.invalidateQueries({ queryKey: ["companies"] })
    },
    onError: (error) => toast.error(error.message),
  })

  const remove = useMutation({
    mutationFn: () => api(`/super/companies/${id}`, "DELETE"),
    onSuccess: () => {
      navigate("/admin/companies")
      queryClient.removeQueries({ queryKey: ["company", id] })
    },
  })

  if (detail.isError) return <ErrorState error={detail.error} />
  if (!detail.data) return <Loading />
  const { company, admins } = detail.data

  return (
    <>
      <p className="text-sm text-muted-foreground"><Link className="hover:underline" to="/admin/companies">Companies</Link> / {company.name}</p>
      <PageHeader title={company.name} description={`${company.slug} · signed up ${date(company.created_at)}`}>
        <Status value={company.status} />
        <FormDialog
          trigger={<Button variant="outline">Edit</Button>}
          title={`Edit ${company.name}`}
          description="A plan set here is granted by hand for 30 days; no payment is taken."
          action="Save changes"
          submit={(values) => api(`/super/companies/${id}`, "PATCH", { name: values.name, status: values.status, plan: values.plan === "keep" ? undefined : values.plan })}
        >
          <Field label="Name" name="name" defaultValue={company.name} required />
          <Choice label="Status" name="status" defaultValue={company.status} options={["trial", "active", "suspended"]} />
          <Choice label="Plan" name="plan" defaultValue="keep" options={["keep", "none", "starter", "business", "enterprise"]} />
        </FormDialog>
        {company.status === "suspended" ? (
          <Button onClick={() => change.mutate("reactivate")}>Reactivate</Button>
        ) : (
          <Confirm
            trigger={<Button variant="destructive">Suspend</Button>}
            title={`Suspend ${company.name}?`}
            description="Its administrators lose access and its computers stop reporting until you reactivate it."
            action="Suspend"
            onConfirm={() => change.mutate("suspend")}
          />
        )}
      </PageHeader>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Administrators" value={detail.data.admin_count} />
        <Stat label="People" value={detail.data.employee_count} />
        <Stat label="Computers" value={detail.data.device_count} />
        <Stat label="Screenshots this month" value={detail.data.screenshot_count_this_month} />
      </div>
      <Card>
        <CardContent>
          <h2 className="font-bold">Administrators</h2>
          <ul className="mt-2 divide-y text-sm">
            {admins.map((email) => (
              <li key={email} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0 break-all text-muted-foreground">{email}</span>
                <FormDialog
                  trigger={<Button size="sm" variant="outline">Reset password</Button>}
                  title="Reset password"
                  description={`Set a new password for ${email} and give it to them privately.`}
                  action="Reset password"
                  submit={(values) => api(`/super/companies/${id}/reset-password`, "POST", { email, password: values.password })}
                >
                  <Field label="New password" name="password" type="password" minLength={8} autoComplete="new-password" required />
                </FormDialog>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <Card className="ring-destructive/40">
        <CardContent className="space-y-3">
          <h2 className="font-bold text-destructive">Delete this company</h2>
          <p className="text-sm text-muted-foreground">Erases its accounts, people, computers, activity and screenshots. This cannot be undone.</p>
          <FormDialog
            trigger={<Button variant="destructive">Delete company</Button>}
            title={`Delete ${company.name}?`}
            description={`Type the company name to confirm. Everything belonging to it is erased permanently.`}
            action="Delete permanently"
            submit={async (values) => {
              if (values.confirm !== company.name) throw new Error("The name does not match.")
              await remove.mutateAsync()
            }}
          >
            <Field label={`Type "${company.name}"`} name="confirm" autoComplete="off" required />
          </FormDialog>
        </CardContent>
      </Card>
    </>
  )
}
