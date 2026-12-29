import { useEffect, useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState, Pill } from "@/components/shared"
import { apiBlob, type Screenshot } from "@/lib/api"
import { date, time } from "@/lib/format"

const TRIGGERS = {
  interval: { label: "Interval", tone: "muted" },
  on_demand: { label: "On demand", tone: "info" },
  blocklist: { label: "Block event", tone: "danger" },
} as const

/** Cloud images have a public URL; locally stored ones need the admin's token. */
function ShotImage({ shot, className }: { shot: Screenshot; className: string }) {
  const local = !shot.url
  const { data: blob, isError } = useQuery({
    queryKey: ["screenshot-image", shot.id],
    queryFn: () => apiBlob(`/company/screenshots/${shot.id}/image`),
    enabled: local,
    staleTime: Infinity,
  })
  const [objectUrl, setObjectUrl] = useState<string>()
  useEffect(() => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    setObjectUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [blob])

  const source = local ? objectUrl : shot.url
  if (isError) return <div className={`${className} grid place-items-center text-xs text-muted-foreground`}>Image unavailable</div>
  if (!source) return <Skeleton className={className} />
  return <img src={source} alt={`Screen of ${shot.employee_name} at ${time(shot.taken_at)}`} className={className} />
}

export function ScreenshotGrid({ shots }: { shots: Screenshot[] }) {
  const [open, setOpen] = useState<Screenshot | null>(null)

  if (!shots.length) {
    return <EmptyState title="No screenshots for this day">Screens are captured every few minutes while the agent is running.</EmptyState>
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {shots.map((shot) => (
          <button
            key={shot.id}
            type="button"
            onClick={() => setOpen(shot)}
            className="overflow-hidden rounded-xl border bg-card text-left transition-shadow hover:shadow-md"
          >
            <ShotImage shot={shot} className="aspect-video w-full bg-muted object-cover" />
            <div className="flex items-center justify-between gap-2 p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{shot.employee_name}</p>
                <p className="text-xs text-muted-foreground">{time(shot.taken_at)}</p>
              </div>
              <Pill tone={TRIGGERS[shot.trigger].tone}>{TRIGGERS[shot.trigger].label}</Pill>
            </div>
          </button>
        ))}
      </div>

      <Dialog open={!!open} onOpenChange={(value) => !value && setOpen(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-6xl">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle>{open.employee_name}</DialogTitle>
                <DialogDescription>
                  {date(open.taken_at)} at {time(open.taken_at)} · {open.hostname ?? "Unknown computer"} · {TRIGGERS[open.trigger].label}
                </DialogDescription>
              </DialogHeader>
              <ShotImage shot={open} className="min-h-64 w-full rounded-lg object-contain" />
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
