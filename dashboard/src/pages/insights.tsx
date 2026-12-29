// Platform insights and page visits. The server answers both in one shape, so
// one screen draws them.
import { useQuery } from "@tanstack/react-query"
import { ArrowDownRight, ArrowUpRight, Lock } from "lucide-react"
import { useState } from "react"
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { ExportMenu } from "@/components/export-menu"
import { Reveal } from "@/components/motion"
import { EmptyState, ErrorState, Filter, Loading, PageHeader } from "@/components/shared"
import { Card, CardContent } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { api, type InsightReport } from "@/lib/api"
import type { ExportReport } from "@/lib/export"

const RANGES = [{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }, { value: "365", label: "1 year" }] as const

const change = (value: number, previous: number | null) => (previous ? Math.round(((value - previous) / previous) * 100) : null)

function Screen({ kind, title, note }: { kind: "insights" | "visits"; title: string; note: string }) {
  const [days, setDays] = useState<(typeof RANGES)[number]["value"]>("30")
  const report = useQuery({ queryKey: [kind, days], queryFn: () => api<InsightReport>(`/super/${kind}?days=${days}`), refetchInterval: 60_000 })
  const data = report.data

  const exportReport = (): ExportReport => ({
    title,
    subtitle: `Last ${days} days`,
    file: kind,
    summary: data!.kpis.map((kpi) => [kpi.label, kpi.value.toLocaleString()]),
    sheets: [
      {
        name: "Summary",
        columns: [
          { key: "measure", header: "Measure", width: 28 },
          { key: "value", header: `Last ${days} days`, kind: "number" },
          { key: "previous", header: `${days} days before`, kind: "number" },
          { key: "change", header: "Change", kind: "percent" },
        ],
        rows: data!.kpis.map((kpi) => ({ measure: kpi.label, value: kpi.value, previous: kpi.previous, change: change(kpi.value, kpi.previous) })),
      },
      {
        name: "Daily",
        columns: [{ key: "day", header: "Date" }, ...data!.series.map((series, i) => ({ key: `s${i}`, header: series.label, kind: "number" as const, total: true }))],
        rows: (data!.series[0]?.points ?? []).map((point, row) => ({ day: point.day, ...Object.fromEntries(data!.series.map((series, i) => [`s${i}`, series.points[row]?.value ?? 0])) })),
      },
      ...data!.breakdowns.map((breakdown) => ({
        name: breakdown.title,
        columns: [{ key: "label", header: breakdown.title, width: 32 }, { key: "value", header: "Count", kind: "number" as const, total: true }],
        rows: breakdown.rows,
      })),
    ],
  })

  return (
    <>
      <PageHeader title={title}>
        <ExportMenu report={exportReport} disabled={!data} />
      </PageHeader>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Filter value={days} onChange={setDays} options={[...RANGES]} />
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><Lock className="size-3.5" /> {note}</p>
      </div>
      {report.isError ? (
        <ErrorState error={report.error} retry={() => report.refetch()} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {data.kpis.map((kpi, index) => {
              const delta = change(kpi.value, kpi.previous)
              const Arrow = delta !== null && delta < 0 ? ArrowDownRight : ArrowUpRight
              return (
                <Reveal key={kpi.label} delay={index * 60}>
                  <Card className="lift h-full">
                    <CardContent>
                      <p className="text-xs text-muted-foreground">{kpi.label}</p>
                      <p className="mt-2 font-heading text-3xl font-extrabold tabular-nums">{kpi.value.toLocaleString()}</p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                        {delta === null ? "Nothing earlier to compare" : <><Arrow className={delta < 0 ? "size-3.5 text-destructive" : "size-3.5 text-success"} /> {Math.abs(delta)}% against the period before</>}
                      </p>
                    </CardContent>
                  </Card>
                </Reveal>
              )
            })}
          </div>
          <div className="grid gap-4 *:min-w-0 lg:grid-cols-2">
            {data.series.map((series, index) => (
              <Card key={series.label}>
                <CardContent>
                  <h2 className="font-bold">{series.label}</h2>
                  <ChartContainer config={{ value: { label: series.label, color: index ? "var(--chart-4)" : "var(--chart-1)" } }} className="mt-3 h-56 w-full">
                    <AreaChart data={series.points}>
                      <CartesianGrid vertical={false} />
                      <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={28} tickFormatter={(day: string) => new Date(`${day}T12:00:00`).toLocaleDateString([], { month: "short", day: "numeric" })} />
                      <YAxis allowDecimals={false} width={30} tickLine={false} axisLine={false} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Area isAnimationActive={false} dataKey="value" type="monotone" stroke="var(--color-value)" fill="var(--color-value)" fillOpacity={0.18} strokeWidth={2} />
                    </AreaChart>
                  </ChartContainer>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="grid gap-4 *:min-w-0 lg:grid-cols-2">
            {data.breakdowns.map((breakdown) => {
              const most = Math.max(1, ...breakdown.rows.map((row) => row.value))
              return (
                <Card key={breakdown.title}>
                  <CardContent>
                    <h2 className="font-bold">{breakdown.title}</h2>
                    {breakdown.rows.length === 0 ? (
                      <EmptyState title="Nothing yet" />
                    ) : (
                      <ul className="mt-3 space-y-3 text-sm">
                        {breakdown.rows.map((row) => (
                          <li key={row.label}>
                            <div className="flex justify-between gap-3"><span className="min-w-0 truncate capitalize">{row.label}</span><span className="font-semibold tabular-nums">{row.value.toLocaleString()}</span></div>
                            <div className="mt-1 h-2 rounded-full bg-muted"><div className="grow-bar h-2 rounded-full bg-primary" style={{ width: `${(row.value / most) * 100}%` }} /></div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}

export const Insights = () => <Screen key="insights" kind="insights" title="Insights" note="Counts only. No screen content or personal data." />
export const Visits = () => <Screen key="visits" kind="visits" title="Visits" note="Counted by page and day. No cookies or visitor identifiers." />
