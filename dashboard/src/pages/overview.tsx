import { useQuery } from "@tanstack/react-query"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { Link } from "react-router"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { EmptyState, ErrorState, Loading, PageHeader, Stat } from "@/components/shared"
import { api, query, type AppUsage, type Overview as OverviewData } from "@/lib/api"
import { dayRange, duration, time } from "@/lib/format"

export function AppBars({ apps, limit = 6 }: { apps: AppUsage[]; limit?: number }) {
  if (!apps.length) return <p className="text-sm text-muted-foreground">No application use recorded yet.</p>
  // The server splits an app's time by category; add it back up per app.
  const totals = new Map<string, number>()
  for (const { app, seconds } of apps) totals.set(app, (totals.get(app) ?? 0) + seconds)
  const sorted = [...totals].map(([app, seconds]) => ({ app, seconds })).sort((a, b) => b.seconds - a.seconds)
  const max = sorted[0].seconds
  return (
    <ul className="space-y-4">
      {sorted.slice(0, limit).map((app) => (
        <li key={app.app}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="truncate">{app.app}</span>
            <span className="shrink-0 font-semibold tabular-nums">{duration(app.seconds)}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-muted">
            <div className="h-2 rounded-full bg-primary" style={{ width: `${(app.seconds / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function Overview() {
  const since = dayRange().from
  const overview = useQuery({
    queryKey: ["overview", since],
    queryFn: () => api<OverviewData>(`/company/overview${query({ since })}`),
    refetchInterval: 10_000,
  })

  if (overview.isError) return <ErrorState error={overview.error} retry={() => overview.refetch()} />
  if (!overview.data) return <Loading />
  const { counts, hours, apps } = overview.data
  const chart = hours.map((bucket) => ({ hour: time(bucket.hour), computers: bucket.computers }))

  return (
    <>
      <PageHeader title="Overview" description="Today, updated every few seconds." />
      {counts.computers === 0 && (
        <EmptyState title="No computers enrolled yet">
          <p>Add a person, then enter their one-time code on their computer.</p>
          <Button asChild className="mt-4">
            <Link to="/app/people">Add your first person</Link>
          </Button>
        </EmptyState>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Online now" value={`${counts.online} of ${counts.computers}`} hint={`${counts.people} people`} />
        <Stat label="Blocked attempts today" value={counts.blocked_today} />
        <Stat label="Offline more than 24h" value={counts.offline_over_day} />
        <Stat label="Active block rules" value={counts.active_rules} />
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="min-w-0 lg:col-span-3">
          <CardHeader>
            <CardTitle>Active computers by hour, today</CardTitle>
          </CardHeader>
          <CardContent>
            {chart.length ? (
              <ChartContainer config={{ computers: { label: "Computers", color: "var(--chart-1)" } }} className="h-64 w-full">
                <BarChart data={chart}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="hour" tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} width={28} tickLine={false} axisLine={false} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar isAnimationActive={false} dataKey="computers" fill="var(--color-computers)" radius={4} maxBarSize={48} />
                </BarChart>
              </ChartContainer>
            ) : (
              <p className="grid h-64 place-items-center text-sm text-muted-foreground">No active time recorded yet today.</p>
            )}
          </CardContent>
        </Card>
        <Card className="min-w-0 lg:col-span-2">
          <CardHeader>
            <CardTitle>Most used apps today</CardTitle>
          </CardHeader>
          <CardContent>
            <AppBars apps={apps} />
          </CardContent>
        </Card>
      </div>
    </>
  )
}
