import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Copy, UserPlus } from "lucide-react"
import { useState, type FormEvent } from "react"
import { useNavigate } from "react-router"
import { toast } from "sonner"

import { ExportMenu } from "@/components/export-menu"
import { upgrade, usePlan } from "@/components/plans"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { DataTable, EmptyState, ErrorState, Filter, Loading, PageHeader, Pill } from "@/components/shared"
import { api, type Person } from "@/lib/api"
import type { ExportReport } from "@/lib/export"
import { ago, isOnline, time } from "@/lib/format"

export function usePeople() {
  return useQuery({ queryKey: ["people"], queryFn: () => api<Person[]>("/company/people"), refetchInterval: 5_000 })
}

export function PersonStatus({ person }: { person: Person }) {
  if (!person.device_id) return <Pill>Not enrolled</Pill>
  if (!isOnline(person.last_seen)) return <Pill>Offline</Pill>
  return person.idle ? <Pill tone="warning">Idle</Pill> : <Pill tone="success">Online</Pill>
}

type Target = { id: string; name: string }
type Code = { code: string; expires_at: string }

/** Step 1: name the person. Step 2: show their one-time enrollment code. */
export function EnrollDialog({ open, target, onClose }: { open: boolean; target: Target | null; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent>{open && <EnrollSteps target={target} />}</DialogContent>
    </Dialog>
  )
}

function EnrollSteps({ target }: { target: Target | null }) {
  const queryClient = useQueryClient()
  const [person, setPerson] = useState(target)

  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<Target>("/company/employees", "POST", body),
    onSuccess: (created) => {
      setPerson(created)
      queryClient.invalidateQueries({ queryKey: ["people"] })
    },
  })
  const code = useQuery({
    queryKey: ["enrollment-code", person?.id],
    queryFn: () => api<Code>(`/company/employees/${person!.id}/enrollment-token`, "POST"),
    enabled: !!person,
    staleTime: Infinity,
    gcTime: 0,
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    create.mutate({ name: form.get("name"), email: form.get("email") || null })
  }

  if (!person) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Add person</DialogTitle>
          <DialogDescription>Step 1 of 2. Who will use the computer?</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Full name</Label>
            <Input id="name" name="name" required autoFocus />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email (optional)</Label>
            <Input id="email" name="email" type="email" />
          </div>
          {create.isError && <p className="text-sm text-destructive">{create.error.message}</p>}
          <Button className="w-full" disabled={create.isPending}>Continue</Button>
        </form>
      </>
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Enroll {person.name}'s computer</DialogTitle>
        <DialogDescription>Open the Hujii agent on that computer and enter this code with your server address.</DialogDescription>
      </DialogHeader>
      {code.isError && <p className="text-sm text-destructive">{code.error.message}</p>}
      {code.data && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted p-4">
          <div>
            <p className="font-mono text-2xl font-bold tracking-widest sm:text-3xl">{code.data.code}</p>
            <p className="mt-1 text-xs text-muted-foreground">Works once. Expires at {time(code.data.expires_at)}.</p>
          </div>
          <Button
            variant="outline"
            onClick={() => navigator.clipboard.writeText(code.data.code).then(() => toast.success("Code copied"))}
          >
            <Copy /> Copy
          </Button>
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        Server address for another computer on your network: <code className="font-mono break-all">http://&lt;this computer's IP&gt;:8080</code>
      </p>
    </>
  )
}

const peopleReport = (rows: Person[]): ExportReport => ({
  title: "People and computers",
  subtitle: "Everyone in the company",
  file: "people",
  summary: [["People", String(rows.length)], ["Computers", String(rows.filter((row) => row.device_id).length)]],
  sheets: [{
    name: "People",
    columns: [
      { key: "name", header: "Person", width: 28 },
      { key: "email", header: "Email", width: 30 },
      { key: "computer", header: "Computer", width: 22 },
      { key: "os", header: "System" },
      { key: "status", header: "Status" },
      { key: "seen", header: "Last seen", kind: "datetime" },
    ],
    rows: rows.map((row) => ({ name: row.name, email: row.email, computer: row.hostname, os: row.os, status: !row.device_id ? "Not enrolled" : !isOnline(row.last_seen) ? "Offline" : row.idle ? "Idle" : "Online", seen: row.last_seen ? new Date(row.last_seen) : null })),
  }],
})

export function People() {
  const plan = usePlan()
  const people = usePeople()
  const navigate = useNavigate()
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState<"all" | "online" | "offline">("all")
  const [dialog, setDialog] = useState<{ target: Target | null } | null>(null)

  const columns: ColumnDef<Person, any>[] = [
    { accessorKey: "name", header: "Person", cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
    {
      accessorFn: (person) => person.hostname ?? "",
      id: "computer",
      header: "Computer",
      cell: ({ row }) =>
        row.original.hostname ? <span className="font-mono text-xs">{row.original.hostname}</span> : <span className="text-muted-foreground">Not enrolled yet</span>,
    },
    { id: "status", header: "Status", enableSorting: false, cell: ({ row }) => <PersonStatus person={row.original} /> },
    { accessorFn: (person) => person.current_app ?? "", id: "app", header: "Last app", cell: ({ row }) => row.original.current_app ?? "—" },
    { accessorFn: (person) => person.last_seen ?? "", id: "seen", header: "Last seen", cell: ({ row }) => ago(row.original.last_seen) },
    {
      id: "actions",
      header: "",
      enableSorting: false,
      cell: ({ row }) => (
        <Button
          size="sm"
          variant="outline"
          onClick={(event) => {
            event.stopPropagation()
            setDialog({ target: row.original })
          }}
        >
          Get code
        </Button>
      ),
    },
  ]

  const rows = (people.data ?? []).filter(
    (person) => status === "all" || isOnline(person.last_seen) === (status === "online"),
  )

  return (
    <>
      <PageHeader title="People" description="Everyone in your company and the computer they use.">
        <ExportMenu report={() => peopleReport(people.data ?? [])} disabled={!people.data?.length} locked={plan.data?.exports === false} />
        <Button onClick={() => setDialog({ target: null })}>
          <UserPlus /> Add person
        </Button>
      </PageHeader>
      <div className="flex flex-wrap items-center gap-3">
        <Input className="w-full sm:max-w-xs" placeholder="Search by name or computer" value={search} onChange={(event) => setSearch(event.target.value)} />
        <Filter
          value={status}
          onChange={setStatus}
          options={[{ value: "all", label: "All" }, { value: "online", label: "Online" }, { value: "offline", label: "Offline" }]}
        />
      </div>
      {people.isError ? (
        <ErrorState error={people.error} retry={() => people.refetch()} />
      ) : !people.data ? (
        <Loading />
      ) : (
        <DataTable
          data={rows}
          columns={columns}
          search={search}
          onRowClick={(person) => navigate(`/app/people/${person.id}`)}
          empty={<EmptyState title="No one to show">Add a person to start enrolling computers.</EmptyState>}
        />
      )}
      {plan.data?.max_computers != null && (
        <p className="text-sm text-muted-foreground">
          {plan.data.computers} of {plan.data.max_computers} computers enrolled on the {plan.data.name} plan.{" "}
          {plan.data.computers >= plan.data.max_computers && (
            <button type="button" className="font-semibold text-primary underline" onClick={() => upgrade("Add more computers with a bigger plan.")}>Upgrade to add more</button>
          )}
        </p>
      )}
      <EnrollDialog open={!!dialog} target={dialog?.target ?? null} onClose={() => setDialog(null)} />
    </>
  )
}
