import { Download, FileSpreadsheet, FileText, Loader2, Table2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { Locked, upgrade } from "@/components/plans"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { download, type ExportReport, type Format } from "@/lib/export"

const FORMATS = [
  { format: "xlsx", icon: FileSpreadsheet, name: "Excel", hint: "Filters, totals and formatting" },
  { format: "pdf", icon: FileText, name: "PDF", hint: "Branded, ready to print or send" },
  { format: "csv", icon: Table2, name: "CSV", hint: "Plain data for other tools" },
] as const

/** The one Export button. The file is made in the browser; nothing is sent anywhere. */
export function ExportMenu({ report, disabled, locked }: { report: () => ExportReport; disabled?: boolean; locked?: boolean }) {
  const [busy, setBusy] = useState(false)

  if (locked) {
    return (
      <Button variant="outline" onClick={() => upgrade("Excel, PDF and CSV exports are part of the paid plans.")}>
        <Download /> Export <Locked />
      </Button>
    )
  }

  const run = async (format: Format) => {
    setBusy(true)
    try {
      await download(format, report())
    } catch (error) {
      console.error(error)
      toast.error("The export could not be made. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" disabled={disabled || busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Download />} Export
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {FORMATS.map(({ format, icon: Icon, name, hint }) => (
          <DropdownMenuItem key={format} onSelect={() => void run(format)} className="gap-3">
            <Icon className="size-4" />
            <span><span className="block font-medium">{name}</span><span className="block text-xs text-muted-foreground">{hint}</span></span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
