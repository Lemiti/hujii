import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState, type FormEvent } from "react"
import { toast } from "sonner"

import {
  Confirm,
  EmptyState,
  ErrorState,
  Loading,
  PageHeader,
  Pill,
  Stat,
} from "@/components/shared"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { api } from "@/lib/api"
import { date } from "@/lib/format"

type Release = {
  id: string
  version: string
  url: string
  notes: string
  published_at: string
}
type ReleaseList = {
  releases: Release[]
  installed: { version: string | null; computers: number }[]
}

const EMPTY = { version: "", url: "", signature: "", notes: "" }

export function AppUpdates() {
  const queryClient = useQueryClient()
  const [form, setForm] = useState(EMPTY)
  const [confirming, setConfirming] = useState(false)
  const data = useQuery({
    queryKey: ["releases"],
    queryFn: () => api<ReleaseList>("/super/releases"),
    refetchInterval: 15_000,
  })

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["releases"] })
  const publish = useMutation({
    mutationFn: () => api("/super/releases", "POST", form),
    onSuccess: () => {
      toast.success(
        `Version ${form.version} published. Computers are asked to update within a minute.`
      )
      setForm(EMPTY)
      refresh()
    },
    onError: (error) => toast.error(error.message),
    onSettled: () => setConfirming(false),
  })
  const withdraw = useMutation({
    mutationFn: (id: string) => api(`/super/releases/${id}`, "DELETE"),
    onSuccess: () => {
      toast.success("Release withdrawn")
      refresh()
    },
    onError: (error) => toast.error(error.message),
  })

  if (data.isError)
    return <ErrorState error={data.error} retry={() => data.refetch()} />
  if (!data.data) return <Loading />
  const { releases, installed } = data.data
  const latest = releases[0]?.version
  const total = installed.reduce((sum, row) => sum + row.computers, 0)
  const current =
    installed.find((row) => row.version === latest)?.computers ?? 0

  const field = (name: keyof typeof EMPTY) => ({
    id: name,
    value: form[name],
    onChange: (event: { target: { value: string } }) => {
      setForm({ ...form, [name]: event.target.value })
      setConfirming(false)
    },
  })

  // The first press checks the fields, the second sends.
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (confirming) publish.mutate()
    else setConfirming(true)
  }

  return (
    <>
      <PageHeader
        title="App updates"
        description="Publish a new version of the desktop app. People are asked to install it on their computer."
      />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <Stat label="Published version" value={latest ?? "None"} />
        <Stat
          label="Computers up to date"
          value={latest ? `${current} of ${total}` : "—"}
        />
        <Stat
          label="Versions in use"
          value={installed.length}
          hint={installed
            .map(
              (row) => `${row.version ?? "0.1.x or unknown"}: ${row.computers}`
            )
            .join(" · ")}
        />
      </div>

      <Card>
        <CardContent>
          <h2 className="font-bold">Publish a version</h2>
          <form className="mt-4 grid gap-4" onSubmit={submit}>
            <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
              <div className="grid gap-2">
                <Label htmlFor="version">Version</Label>
                <Input
                  {...field("version")}
                  placeholder="0.2.1"
                  required
                  pattern="\d+\.\d+\.\d+.*"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="url">Installer download link</Label>
                <Input
                  {...field("url")}
                  type="url"
                  placeholder="https://github.com/…/Hujii.Agent_0.2.1_x64-setup.exe"
                  required
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="signature">
                Signature (contents of the .sig file)
              </Label>
              <Textarea
                {...field("signature")}
                className="font-mono text-xs break-all"
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="notes">Notes (optional)</Label>
              <Textarea {...field("notes")} />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={publish.isPending}>
                {publish.isPending
                  ? "Publishing…"
                  : confirming
                    ? `Yes, send ${form.version} to all computers`
                    : "Publish update"}
              </Button>
              {confirming && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConfirming(false)}
                >
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {releases.length === 0 ? (
        <EmptyState title="Nothing published yet" />
      ) : (
        <Card>
          <CardContent>
            <h2 className="font-bold">Releases</h2>
            <ul className="mt-2 divide-y">
              {releases.map((release, index) => (
                <li
                  key={release.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0 text-sm">
                    <p className="flex items-center gap-2 font-medium">
                      {release.version}{" "}
                      {index === 0 && <Pill tone="success">Offered now</Pill>}
                    </p>
                    <p className="break-all text-muted-foreground">
                      {date(release.published_at)} ·{" "}
                      <a className="hover:underline" href={release.url}>
                        {release.url}
                      </a>
                    </p>
                    {release.notes && (
                      <p className="whitespace-pre-line text-muted-foreground">
                        {release.notes}
                      </p>
                    )}
                  </div>
                  <Confirm
                    trigger={
                      <Button variant="outline" size="sm">
                        Withdraw
                      </Button>
                    }
                    title={`Withdraw ${release.version}?`}
                    description="Computers stop being offered this version. Those that already installed it keep it."
                    action="Withdraw"
                    onConfirm={() => withdraw.mutate(release.id)}
                  />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </>
  )
}
