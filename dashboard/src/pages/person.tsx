import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Camera } from "lucide-react"
import { useState, type FormEvent } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { toast } from "sonner"

import { Locked, upgrade, usePlan } from "@/components/plans"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Confirm, EmptyState, ErrorState, Loading } from "@/components/shared"
import { api, query, type AppUsage, type Classification, type Report } from "@/lib/api"
import { ago, dayKey, dayRange, duration, percent, tzOffset } from "@/lib/format"
import { ActivityTable, DayInput, ScreenshotFeed } from "./activity"
import { AppBars } from "./overview"
import { EnrollDialog, PersonStatus, usePeople } from "./people"

const CLASSES: { id: Classification; label: string; color: string }[] = [
  { id: "productive", label: "Productive", color: "bg-chart-1" },
  { id: "neutral", label: "Neutral", color: "bg-chart-2" },
  { id: "unproductive", label: "Unproductive", color: "bg-chart-3" },
]

export function CategorySplit({ apps }: { apps: AppUsage[] }) {
  const total = apps.reduce((sum, app) => sum + app.seconds, 0)
  const parts = CLASSES.map((item) => ({
    ...item,
    seconds: apps.filter((app) => app.classification === item.id).reduce((sum, app) => sum + app.seconds, 0),
  }))
  return (
    <div className="space-y-4">
      <div className="flex h-8 overflow-hidden rounded-lg bg-muted" role="img" aria-label="Time by category">
        {parts.map((part) => (
          <div key={part.id} className={part.color} style={{ width: `${percent(part.seconds, total)}%` }} />
        ))}
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        {parts.map((part) => (
          <div key={part.id}>
            <dt className="flex items-center gap-2">
              <span className={`size-2 rounded-full ${part.color}`} /> {part.label}
            </dt>
            <dd className="mt-1 font-semibold tabular-nums">
              {duration(part.seconds)} · {percent(part.seconds, total)}%
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Ring({ value, size }: { value: number; size: number }) {
  return (
    <div
      className="grid place-items-center rounded-full"
      style={{ width: size, height: size, background: `conic-gradient(var(--primary) ${value}%, var(--muted) 0)` }}
    >
      <div className="grid place-items-center rounded-full bg-card font-heading font-bold" style={{ width: size * 0.78, height: size * 0.78, fontSize: size / 5 }}>
        {value}%
      </div>
    </div>
  )
}

function Productivity({ employeeId, day }: { employeeId: string; day: string }) {
  const plan = usePlan()
  const span = plan.data?.long_reports === false ? 2 : 7
  const fetchReport = (days: number) => api<Report>(`/company/reports${query({ ...dayRange(day, days), employee_id: employeeId, tz_offset: tzOffset() })}`)
  const today = useQuery({ queryKey: ["reports", employeeId, day, 1], queryFn: () => fetchReport(1), refetchInterval: 15_000 })
  const week = useQuery({ queryKey: ["reports", employeeId, day, span], queryFn: () => fetchReport(span), refetchInterval: 60_000 })

  if (today.isError) return <ErrorState error={today.error} />
  if (!today.data || !week.data) return <Loading />

  const totals = today.data.people[0]
  const active = totals?.active_seconds ?? 0
  const tracked = active + (totals?.idle_seconds ?? 0)

  return (
    <div className="space-y-4">
      <div className="grid gap-4 *:min-w-0 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Active time</CardTitle></CardHeader>
          <CardContent className="flex flex-col items-center gap-3">
            <Ring value={percent(active, tracked)} size={160} />
            <p className="text-sm text-muted-foreground">Active {duration(active)} of {duration(tracked)} tracked</p>
            <p className="text-xs text-muted-foreground">{totals?.keystrokes ?? 0} key presses · {totals?.clicks ?? 0} clicks</p>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Time by category</CardTitle></CardHeader>
          <CardContent className="space-y-6">
            <CategorySplit apps={today.data.apps} />
            <AppBars apps={today.data.apps} limit={5} />
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader><CardTitle>Past {span} days</CardTitle></CardHeader>
        <CardContent>
          {week.data.days.length ? (
            <div className="flex gap-3 overflow-x-auto">
              {week.data.days.map((item) => (
                <div key={item.day} className="flex min-w-24 flex-1 flex-col items-center gap-2 rounded-lg border p-3 text-xs">
                  <span className="font-medium">{new Date(`${item.day}T12:00:00`).toLocaleDateString([], { weekday: "short", day: "numeric" })}</span>
                  <Ring value={percent(item.active_seconds, item.active_seconds + item.idle_seconds)} size={60} />
                  <span className="text-muted-foreground">{duration(item.active_seconds)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No data yet.</p>
          )}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">
        The score is active time as a share of tracked time. Key presses and clicks are counted, never recorded.
      </p>
    </div>
  )
}

export function PersonDetail() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const people = usePeople()
  const plan = usePlan()
  const [day, setDay] = useState(dayKey())
  const [renaming, setRenaming] = useState(false)
  const [enrolling, setEnrolling] = useState(false)
  const person = people.data?.find((item) => item.id === id)

  const action = useMutation({
    mutationFn: ({ path, method, body }: { path: string; method: string; body?: unknown; done: string }) => api(path, method, body),
    onSuccess: (_, { done }) => {
      toast.success(done)
      queryClient.invalidateQueries({ queryKey: ["people"] })
    },
    onError: (error) => toast.error(error.message),
  })

  if (people.isError) return <ErrorState error={people.error} />
  if (!people.data) return <Loading />
  if (!person) return <EmptyState title="Person not found"><Link className="text-primary" to="/app/people">Back to People</Link></EmptyState>

  const rename = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = new FormData(event.currentTarget).get("name")
    action.mutate({ path: `/company/employees/${id}`, method: "PATCH", body: { name }, done: "Name updated" })
    setRenaming(false)
  }

  return (
    <>
      <p className="text-sm text-muted-foreground"><Link className="hover:underline" to="/app/people">People</Link> / {person.name}</p>
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold break-words">{person.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              {person.hostname && <code className="rounded bg-muted px-2 py-0.5 font-mono text-xs">{person.hostname}</code>}
              <PersonStatus person={person} />
              <span>Last seen: {ago(person.last_seen)}</span>
            </div>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            {person.device_id && (
              <Button
                onClick={() =>
                  plan.data?.on_demand === false
                    ? upgrade("Taking a screenshot on demand is part of the paid plans.")
                    : action.mutate({ path: `/company/devices/${person.device_id}/capture-now`, method: "POST", done: "Screenshot requested. It arrives in a few seconds." })
                }
              >
                <Camera /> Capture now {plan.data?.on_demand === false && <Locked />}
              </Button>
            )}
            <Button variant="outline" onClick={() => setEnrolling(true)}>Get code</Button>
            <Button variant="outline" onClick={() => setRenaming(true)}>Rename</Button>
            {person.device_id && (
              <Confirm
                trigger={<Button variant="outline">Revoke computer</Button>}
                title="Revoke this computer?"
                description="It stops reporting immediately and must be enrolled again with a new code."
                action="Revoke"
                onConfirm={() => action.mutate({ path: `/company/devices/${person.device_id}/revoke`, method: "POST", done: "Computer revoked" })}
              />
            )}
            <Confirm
              trigger={<Button variant="destructive">Remove person</Button>}
              title={`Remove ${person.name}?`}
              description="Their computers stop reporting and they are hidden from the console."
              action="Remove"
              onConfirm={() => {
                action.mutate({ path: `/company/employees/${id}`, method: "DELETE", done: "Person removed" })
                navigate("/app/people")
              }}
            />
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="activity">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="w-full sm:w-fit">
            <TabsTrigger value="activity">Activity</TabsTrigger>
            <TabsTrigger value="screenshots">Screenshots</TabsTrigger>
            <TabsTrigger value="productivity">Productivity</TabsTrigger>
          </TabsList>
          <DayInput value={day} onChange={setDay} />
        </div>
        <TabsContent value="activity" className="mt-4"><ActivityTable employeeId={id} day={day} /></TabsContent>
        <TabsContent value="screenshots" className="mt-4"><ScreenshotFeed employeeId={id} day={day} /></TabsContent>
        <TabsContent value="productivity" className="mt-4"><Productivity employeeId={id} day={day} /></TabsContent>
      </Tabs>

      <Dialog open={renaming} onOpenChange={setRenaming}>
        <DialogContent>
          <DialogHeader><DialogTitle>Rename</DialogTitle></DialogHeader>
          <form onSubmit={rename} className="space-y-4">
            <Input name="name" aria-label="Name" defaultValue={person.name} required />
            <Button className="w-full">Save</Button>
          </form>
        </DialogContent>
      </Dialog>
      <EnrollDialog open={enrolling} target={person} onClose={() => setEnrolling(false)} />
    </>
  )
}
