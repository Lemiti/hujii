// One column spec drives Excel, PDF and CSV, so the three cannot drift apart.
// The spreadsheet and PDF libraries are loaded only when someone exports.

export type Kind = "text" | "number" | "percent" | "hours" | "date" | "datetime" | "status"
export type Value = string | number | Date | null | undefined
export type Column = { key: string; header: string; kind?: Kind; total?: boolean; width?: number }
export type Sheet = { name: string; columns: Column[]; rows: Record<string, Value>[] }
export type ExportReport = {
  title: string
  /** For example "Acme Logistics · 1 Dec to 7 Dec". */
  subtitle: string
  /** File name without "Hujii_", date or extension. */
  file: string
  summary?: [string, string][]
  sheets: Sheet[]
}
export type Format = "xlsx" | "pdf" | "csv"

const PETROL = "0E6070"
const DEEP = "08323B"
const MARIGOLD = "F2B441"
const ZEBRA = "F6F8F7"
const LINE = "D7DFDD"
const INK = "13201F"
const rgb = (hex: string): [number, number, number] => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]

const pad = (n: number) => String(n).padStart(2, "0")
const day = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const dateTime = (d: Date) => `${day(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
const numeric = (kind?: Kind) => kind === "number" || kind === "percent" || kind === "hours"

function text(value: Value, kind?: Kind): string {
  if (value === null || value === undefined || value === "") return "-"
  if (value instanceof Date) return kind === "date" ? day(value) : dateTime(value)
  if (kind === "hours") return Number(value).toFixed(2)
  if (kind === "percent") return `${value}%`
  if (kind === "number") return Number(value).toLocaleString("en-US")
  return String(value)
}

/** Stops a cell such as "=HYPERLINK(...)" in a window title being run by a spreadsheet. */
const safe = (value: string) => (/^[=+\-@\t\r]/.test(value) && value !== "-" ? `'${value}` : value)

const total = (sheet: Sheet, key: string) => sheet.rows.reduce((sum, row) => sum + (Number(row[key]) || 0), 0)

/** The Hujii mark on a white tile, drawn here so no image file is needed. */
function logoPng(): string {
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = 192
  const c = canvas.getContext("2d")!
  const box = (colour: string, x: number, y: number, w: number, h: number, r: number) => {
    c.fillStyle = `#${colour}`
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fill()
  }
  box("FFFFFF", 0, 0, 192, 192, 40)
  c.translate(96 - 48 * 1.55, 96 - 48 * 1.55)
  c.scale(1.55, 1.55)
  box(MARIGOLD, 25, 37, 46, 22, 0)
  box(PETROL, 14, 20, 22, 72, 11)
  box(PETROL, 60, 4, 22, 72, 11)
  return canvas.toDataURL("image/png")
}

async function excel(report: ExportReport): Promise<Blob> {
  const { default: ExcelJS } = await import("exceljs")
  const book = new ExcelJS.Workbook()
  book.creator = "Hujii"
  book.created = new Date()
  const logo = book.addImage({ base64: logoPng(), extension: "png" })
  const argb = (hex: string) => ({ argb: `FF${hex}` })

  for (const sheet of report.sheets) {
    const ws = book.addWorksheet(sheet.name.slice(0, 31), { properties: { tabColor: argb(PETROL) } })
    const last = sheet.columns.length
    const HEAD = 5

    sheet.columns.forEach((column, i) => {
      const longest = Math.max(column.header.length + 4, ...sheet.rows.map((row) => text(row[column.key], column.kind).length + 2))
      ws.getColumn(i + 1).width = column.width ?? Math.min(48, Math.max(i === 0 ? 24 : 12, longest))
    })

    // Title band: the logo in the first column, the words beside it.
    for (let r = 1; r <= 3; r++) {
      ws.getRow(r).height = r === 1 ? 28 : 18
      for (let col = 1; col <= last; col++) ws.getCell(r, col).fill = { type: "pattern", pattern: "solid", fgColor: argb(DEEP) }
    }
    const lines = [
      [`Hujii · ${report.title}`, 16, true, "FFFFFF"],
      [report.subtitle, 10, false, "CFE3E6"],
      [`Generated ${dateTime(new Date())}${report.summary?.length ? `   |   ${report.summary.map(([k, v]) => `${k}: ${v}`).join("   |   ")}` : ""}`, 10, false, "CFE3E6"],
    ] as const
    lines.forEach(([value, size, bold, colour], i) => {
      const cell = ws.getCell(i + 1, 1)
      cell.value = value
      cell.font = { size, bold, color: argb(colour) }
      cell.alignment = { vertical: "middle", indent: 6 }
    })
    ws.addImage(logo, { tl: { col: 0.12, row: 0.3 }, ext: { width: 40, height: 40 }, editAs: "absolute" })
    ws.getRow(4).height = 8

    const head = ws.getRow(HEAD)
    head.height = 26
    sheet.columns.forEach((column, i) => {
      const cell = head.getCell(i + 1)
      cell.value = column.header
      cell.font = { bold: true, color: argb("FFFFFF") }
      cell.fill = { type: "pattern", pattern: "solid", fgColor: argb(PETROL) }
      cell.alignment = { vertical: "middle", horizontal: numeric(column.kind) ? "right" : "left", indent: 1 }
      cell.border = { bottom: { style: "medium", color: argb(MARIGOLD) } }
    })

    sheet.rows.forEach((record, r) => {
      const row = ws.getRow(HEAD + 1 + r)
      sheet.columns.forEach((column, i) => {
        const cell = row.getCell(i + 1)
        const value = record[column.key]
        if (numeric(column.kind) && value !== null && value !== undefined && value !== "") {
          cell.value = Number(value)
          cell.numFmt = column.kind === "hours" ? "0.00" : column.kind === "percent" ? '0"%"' : "#,##0"
        } else if (value instanceof Date) {
          // Excel has no time zones: shift so it shows the reader's local time.
          cell.value = new Date(value.getTime() - value.getTimezoneOffset() * 60_000)
          cell.numFmt = column.kind === "date" ? "yyyy-mm-dd" : "yyyy-mm-dd hh:mm"
        } else {
          cell.value = safe(text(value, column.kind))
        }
        cell.alignment = { vertical: "middle", horizontal: numeric(column.kind) ? "right" : "left", indent: 1, wrapText: true }
        cell.border = { bottom: { style: "thin", color: argb(LINE) } }
        if (r % 2) cell.fill = { type: "pattern", pattern: "solid", fgColor: argb(ZEBRA) }
      })
    })

    const end = HEAD + sheet.rows.length
    if (sheet.rows.length && sheet.columns.some((column) => column.total)) {
      const row = ws.getRow(end + 1)
      row.getCell(1).value = "Total"
      sheet.columns.forEach((column, i) => {
        const cell = row.getCell(i + 1)
        if (column.total) {
          const letter = ws.getColumn(i + 1).letter
          // SUBTOTAL follows the filter, so totals match the rows on screen.
          cell.value = { formula: `SUBTOTAL(109,${letter}${HEAD + 1}:${letter}${end})`, result: total(sheet, column.key) }
          cell.numFmt = column.kind === "hours" ? "0.00" : "#,##0"
          cell.alignment = { horizontal: "right" }
        }
        cell.font = { bold: true }
        cell.border = { top: { style: "medium", color: argb(PETROL) } }
      })
    }

    ws.views = [{ state: "frozen", ySplit: HEAD, showGridLines: false }]
    if (sheet.rows.length) ws.autoFilter = { from: { row: HEAD, column: 1 }, to: { row: end, column: last } }
    ws.pageSetup = { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${HEAD}:${HEAD}` }
    ws.headerFooter = { oddFooter: "&L&8Hujii · The day, in focus&R&8Page &P of &N" }
  }
  return new Blob([await book.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })
}

async function pdf(report: ExportReport): Promise<Blob> {
  const [{ default: JsPdf }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")])
  const doc = new JsPdf({ orientation: "landscape", unit: "mm", format: "a4" })
  const width = doc.internal.pageSize.getWidth()
  const height = doc.internal.pageSize.getHeight()
  const MARGIN = 10

  doc.setFillColor(...rgb(DEEP))
  doc.rect(0, 0, width, 24, "F")
  doc.setFillColor(...rgb(MARIGOLD))
  doc.rect(0, 24, width, 1, "F")
  doc.addImage(logoPng(), "PNG", MARGIN, 4, 16, 16)
  doc.setTextColor(255, 255, 255)
  doc.setFont("helvetica", "bold").setFontSize(16).text(report.title, MARGIN + 21, 11.5)
  doc.setFont("helvetica", "normal").setFontSize(9).text(report.subtitle, MARGIN + 21, 18)
  doc.text(`Generated ${dateTime(new Date())}`, width - MARGIN, 18, { align: "right" })

  let y = 31
  if (report.summary?.length) {
    const each = (width - MARGIN * 2 - (report.summary.length - 1) * 4) / report.summary.length
    report.summary.forEach(([label, value], i) => {
      const x = MARGIN + i * (each + 4)
      doc.setFillColor(...rgb(ZEBRA))
      doc.roundedRect(x, y, each, 15, 2, 2, "F")
      doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(78, 96, 93).text(label, x + 3, y + 5.5)
      doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(...rgb(INK)).text(value, x + 3, y + 11.5)
    })
    y += 21
  }

  for (const sheet of report.sheets) {
    if (y > height - 40) {
      doc.addPage()
      y = 16
    }
    doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(...rgb(PETROL)).text(sheet.name, MARGIN, y + 3)
    const totals = sheet.rows.length && sheet.columns.some((column) => column.total)
    autoTable(doc, {
      startY: y + 6,
      margin: { left: MARGIN, right: MARGIN, top: 14, bottom: 14 },
      head: [sheet.columns.map((column) => column.header)],
      body: sheet.rows.length
        ? sheet.rows.map((row) => sheet.columns.map((column) => text(row[column.key], column.kind)))
        : [[{ content: "Nothing to show for this selection.", colSpan: sheet.columns.length }]],
      foot: totals
        ? [sheet.columns.map((column, i) => (column.total ? text(column.kind === "hours" ? total(sheet, column.key) : Math.round(total(sheet, column.key)), column.kind) : i === 0 ? "Total" : ""))]
        : undefined,
      showFoot: "lastPage",
      theme: "plain",
      styles: { fontSize: 8, cellPadding: 2.2, overflow: "linebreak", valign: "middle", textColor: rgb(INK), lineColor: rgb(LINE), lineWidth: { bottom: 0.2 } },
      headStyles: { fillColor: rgb(PETROL), textColor: 255, fontStyle: "bold" },
      footStyles: { fontStyle: "bold", lineColor: rgb(PETROL), lineWidth: { top: 0.5 } },
      alternateRowStyles: { fillColor: rgb(ZEBRA) },
      columnStyles: Object.fromEntries(
        sheet.columns.map((column, i) => [i, { halign: numeric(column.kind) ? "right" : "left", ...(column.width ? { cellWidth: column.width * 1.7 } : {}) }])
      ),
      didParseCell: (data) => {
        if (numeric(sheet.columns[data.column.index]?.kind)) data.cell.styles.halign = "right"
      },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8
  }

  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page)
    doc.setDrawColor(...rgb(LINE)).line(MARGIN, height - 10, width - MARGIN, height - 10)
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(100, 116, 139)
    doc.text("Hujii · The day, in focus · Confidential", MARGIN, height - 6)
    doc.text(`Page ${page} of ${pages}`, width - MARGIN, height - 6, { align: "right" })
  }
  return doc.output("blob")
}

/** UTF-8 with a mark so Excel reads Amharic and other scripts correctly. */
function csv(report: ExportReport): Blob {
  const quote = (value: string) => `"${safe(value).replace(/"/g, '""')}"`
  const lines: string[] = []
  report.sheets.forEach((sheet, i) => {
    if (i) lines.push("")
    if (report.sheets.length > 1) lines.push(quote(sheet.name))
    lines.push(sheet.columns.map((column) => quote(column.header)).join(","))
    for (const row of sheet.rows) {
      lines.push(sheet.columns.map((column) => {
        const value = row[column.key]
        return numeric(column.kind) && typeof value === "number" ? String(value) : quote(text(value, column.kind))
      }).join(","))
    }
  })
  return new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8" })
}

export async function buildExport(format: Format, report: ExportReport): Promise<Blob> {
  return format === "xlsx" ? excel(report) : format === "pdf" ? pdf(report) : csv(report)
}

export async function download(format: Format, report: ExportReport) {
  const url = URL.createObjectURL(await buildExport(format, report))
  const link = document.createElement("a")
  link.href = url
  link.download = `Hujii_${report.file.replace(/[^\w.-]+/g, "_")}_${day(new Date())}.${format}`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
