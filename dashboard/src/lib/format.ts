export function duration(seconds: number) {
  if (seconds < 60) return seconds > 0 ? `${seconds}s` : "0m"
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  return hours ? `${hours}h ${String(minutes).padStart(2, "0")}m` : `${minutes}m`
}

export function ago(iso: string | null) {
  if (!iso) return "Never"
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (seconds < 60) return "Just now"
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`
  return `${Math.floor(seconds / 86400)} d ago`
}

export const time = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })

export const date = (iso: string) =>
  new Date(iso).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })

export const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)

/** `yyyy-mm-dd` for a date in the viewer's own time zone. */
export function dayKey(value = new Date()) {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

/** ISO bounds for `days` whole local days ending on `day` (inclusive). */
export function dayRange(day = dayKey(), days = 1) {
  const from = new Date(`${day}T00:00:00`)
  from.setDate(from.getDate() - (days - 1))
  const to = new Date(`${day}T00:00:00`)
  to.setDate(to.getDate() + 1)
  return { from: from.toISOString(), to: to.toISOString() }
}

export const tzOffset = () => -new Date().getTimezoneOffset()

/** A computer counts as online if it checked in within the last minute. */
export const isOnline = (lastSeen: string | null) =>
  !!lastSeen && Date.now() - new Date(lastSeen).getTime() < 60_000

export function downloadCsv(name: string, rows: (string | number)[][]) {
  const escape = (cell: string | number) => {
    let text = String(cell)
    // Stop spreadsheet programs treating a cell as a formula.
    if (/^[=+\-@]/.test(text)) text = `'${text}`
    return `"${text.replaceAll('"', '""')}"`
  }
  const csv = rows.map((row) => row.map(escape).join(",")).join("\r\n")
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }))
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}
