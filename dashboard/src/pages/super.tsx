import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { useState } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Confirm, DataTable, EmptyState, ErrorState, Filter, Loading, PageHeader, Pill, Stat } from "@/components/shared"
import { api, type CompanyDetail, type CompanySummary } from "@/lib/api"
import { ago, date } from "@/lib/format"

const TONE = { active: "success", trial: "warning", suspended: "danger" } as const

const Status = ({ value }: { value: string }) => <Pill tone={TONE[value as keyof typeof TONE] ?? "muted"}>{value}</Pill>

const columns: ColumnDef<CompanySummary, any>[] = [
  { accessorKey: "name", header: "Company", cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
  { accessorKey: "status", header: "Status", cell: ({ row }) => <Status value={row.original.status} /> },
  { accessorFn: (row) => row.plan ?? "", id: "plan", header: "Plan", cell: ({ row }) => row.original.plan ?? "—" },
  { accessorKey: "employee_count", header: "People" },
  { accessorKey: "device_count", header: "Computers" },
  { accessorKey: "created_at", header: "Signed up", cell: ({ row }) => date(row.original.created_at) },
  { accessorFn: (row) => row.last_activity ?? "", id: "activity", header: "Last activity", cell: ({ row }) => ago(row.original.last_activity) },
]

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
      <PageHeader title="Companies" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Total companies" value={companies.data.length} />
        <Stat label="Active" value={count("active")} />
        <Stat label="On trial" value={count("trial")} />
        <Stat label="Suspended" value={count("suspended")} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input className="w-full sm:max-w-xs" placeholder="Search companies" value={search} onChange={(event) => setSearch(event.target.value)} />
        <Filter
          value={status}
          onChange={setStatus}
          options={[{ value: "all", label: "All" }, { value: "trial", label: "Trial" }, { value: "active", label: "Active" }, { value: "suspended", label: "Suspended" }]}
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

export function CompanyPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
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

  if (detail.isError) return <ErrorState error={detail.error} />
  if (!detail.data) return <Loading />
  const { company, admins } = detail.data

  return (
    <>
      <p className="text-sm text-muted-foreground"><Link className="hover:underline" to="/admin">Companies</Link> / {company.name}</p>
      <PageHeader title={company.name} description={`${company.slug} · signed up ${date(company.created_at)}`}>
        <Status value={company.status} />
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
          <ul className="mt-2 text-sm text-muted-foreground">{admins.map((email) => <li key={email} className="break-all">{email}</li>)}</ul>
        </CardContent>
      </Card>
    </>
  )
}
