import { keepPreviousData, useQuery } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { useState } from "react"

import { ExportMenu } from "@/components/export-menu"
import { upgrade, usePlan } from "@/components/plans"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DataTable, EmptyState, ErrorState, Filter, Loading, PageHeader } from "@/components/shared"
import { ScreenshotGrid } from "@/components/screenshots"
import { api, query, type ActivityRow, type Screenshot } from "@/lib/api"
import type { ExportReport } from "@/lib/export"
import { dayKey, dayRange, time } from "@/lib/format"
import { usePeople } from "./people"

export function PersonSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const people = usePeople()
  return (
    <Select value={value || "all"} onValueChange={(next) => onChange(next === "all" ? "" : next)}>
      <SelectTrigger className="w-full sm:w-52" aria-label="Person">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All people</SelectItem>
        {people.data?.map((person) => (
          <SelectItem key={person.id} value={person.id}>{person.name}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function DayInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const plan = usePlan()
  // Free companies can look at today and yesterday.
  const min = plan.data && !plan.data.long_reports ? dayKey(new Date(Date.now() - 86_400_000)) : undefined
  return (
    <Input type="date" className="w-full sm:w-40" aria-label="Day" value={value} min={min} max={dayKey()} onChange={(event) => onChange(event.target.value || dayKey())} />
  )
}

const columns: ColumnDef<ActivityRow, any>[] = [
  { accessorKey: "recorded_at", header: "Time", cell: ({ row }) => <span className="tabular-nums">{time(row.original.recorded_at)}</span> },
  { accessorKey: "employee_name", header: "Person" },
  { accessorKey: "executable_name", header: "Application", cell: ({ row }) => <span className="font-medium">{row.original.executable_name}</span> },
  {
    accessorKey: "window_title",
    header: "Window title",
    cell: ({ row }) => <span className="block max-w-xl break-words text-muted-foreground @2xl:truncate" title={row.original.window_title}>{row.original.window_title}</span>,
  },
]

export function ActivityTable({ employeeId, day }: { employeeId: string; day: string }) {
  const [search, setSearch] = useState("")
  const activity = useQuery({
    queryKey: ["activity", employeeId, day, search],
    queryFn: () => api<ActivityRow[]>(`/company/telemetry${query({ ...dayRange(day), employee_id: employeeId, q: search })}`),
    refetchInterval: 10_000,
    placeholderData: keepPreviousData,
  })

  return (
    <div className="space-y-3">
      <Input className="w-full sm:max-w-sm" placeholder="Search application or window title" value={search} onChange={(event) => setSearch(event.target.value)} />
      {activity.isError ? (
        <ErrorState error={activity.error} retry={() => activity.refetch()} />
      ) : !activity.data ? (
        <Loading />
      ) : (
        <DataTable
          data={activity.data}
          columns={columns}
          empty={<EmptyState title="No activity to show">Nothing was recorded for this day and filter.</EmptyState>}
        />
      )}
    </div>
  )
}

/** Same query as the table with no search, so the file matches the day on screen. */
function ActivityExport({ employeeId, day }: { employeeId: string; day: string }) {
  const plan = usePlan()
  const activity = useQuery({
    queryKey: ["activity", employeeId, day, ""],
    queryFn: () => api<ActivityRow[]>(`/company/telemetry${query({ ...dayRange(day), employee_id: employeeId })}`),
  })
  const report = (): ExportReport => ({
    title: "Activity log",
    subtitle: `${day}${activity.data!.length >= 500 ? " · newest 500 records" : ""}`,
    file: `activity_${day}`,
    summary: [["Records", String(activity.data!.length)], ["People", String(new Set(activity.data!.map((row) => row.employee_name)).size)]],
    sheets: [{
      name: "Activity",
      columns: [
        { key: "time", header: "Time", kind: "datetime", width: 18 },
        { key: "person", header: "Person", width: 24 },
        { key: "app", header: "Application", width: 24 },
        { key: "title", header: "Window title", width: 70 },
      ],
      rows: activity.data!.map((row) => ({ time: new Date(row.recorded_at), person: row.employee_name, app: row.executable_name, title: row.window_title })),
    }],
  })
  return <ExportMenu report={report} disabled={!activity.data?.length} locked={plan.data?.exports === false} />
}

export function Activity() {
  const [person, setPerson] = useState("")
  const [day, setDay] = useState(dayKey())
  return (
    <>
      <PageHeader title="Activity" description="Foreground application, recorded every 30 seconds while the person is active.">
        <PersonSelect value={person} onChange={setPerson} />
        <DayInput value={day} onChange={setDay} />
        <ActivityExport employeeId={person} day={day} />
      </PageHeader>
      <ActivityTable employeeId={person} day={day} />
    </>
  )
}

export function ScreenshotFeed({ employeeId, day }: { employeeId: string; day: string }) {
  const [trigger, setTrigger] = useState<"" | Screenshot["trigger"]>("")
  const shots = useQuery({
    queryKey: ["screenshots", employeeId, day, trigger],
    queryFn: () => api<Screenshot[]>(`/company/screenshots${query({ ...dayRange(day), employee_id: employeeId, trigger })}`),
    refetchInterval: 8_000,
    placeholderData: keepPreviousData,
  })

  return (
    <div className="space-y-4">
      <Filter
        value={trigger}
        onChange={setTrigger}
        options={[{ value: "", label: "All" }, { value: "interval", label: "Interval" }, { value: "on_demand", label: "On demand" }, { value: "blocklist", label: "Block event" }]}
      />
      {shots.isError ? (
        <ErrorState error={shots.error} retry={() => shots.refetch()} />
      ) : !shots.data ? (
        <Loading />
      ) : (
        <ScreenshotGrid shots={shots.data} />
      )}
    </div>
  )
}

const kept = (hours: number) => (hours < 48 ? `${hours} hours` : `${hours / 24} days`)

export function Screenshots() {
  const plan = usePlan()
  const [person, setPerson] = useState("")
  const [day, setDay] = useState(dayKey())
  return (
    <>
      <PageHeader title="Screenshots" description="Captured every 5 minutes, on request, and when a block rule fires.">
        <PersonSelect value={person} onChange={setPerson} />
        <DayInput value={day} onChange={setDay} />
      </PageHeader>
      {plan.data && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 text-sm">
          <p>
            On the {plan.data.name} plan screenshots are permanently deleted after <strong>{kept(plan.data.retention_hours)}</strong>
            {plan.data.blocked_retention_hours !== plan.data.retention_hours && <> (blocked-app screenshots after <strong>{kept(plan.data.blocked_retention_hours)}</strong>)</>}.
          </p>
          {plan.data.id === "free" && <Button size="sm" onClick={() => upgrade("Keep screenshots for up to 90 days.")}>Keep them longer</Button>}
        </div>
      )}
      <ScreenshotFeed employeeId={person} day={day} />
    </>
  )
}
