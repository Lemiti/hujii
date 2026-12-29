// Renders the small subset of Markdown used by the legal pages: "## " headings,
// "- " lists, **bold** and paragraphs. Text stays text; no HTML is injected.
import type { ReactNode } from "react"

const inline = (text: string): ReactNode[] =>
  text.split("**").map((part, index) => (index % 2 ? <strong key={index} className="font-semibold text-foreground">{part}</strong> : part))

export const anchor = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")

export const headings = (body: string) => body.split(/\r?\n/).filter((line) => line.startsWith("## ")).map((line) => line.slice(3).trim())

export function Markdown({ body }: { body: string }) {
  const blocks: ReactNode[] = []
  let paragraph: string[] = []
  let items: string[] = []

  const flush = () => {
    const key = blocks.length
    if (paragraph.length) {
      blocks.push(
        <p key={key} className="mt-3 leading-7 whitespace-pre-line text-muted-foreground">
          {inline(paragraph.join("\n"))}
        </p>
      )
    } else if (items.length) {
      blocks.push(
        <ul key={key} className="mt-3 list-disc space-y-1.5 pl-5 leading-7 text-muted-foreground marker:text-primary">
          {items.map((item, index) => <li key={index}>{inline(item)}</li>)}
        </ul>
      )
    }
    paragraph = []
    items = []
  }

  for (const line of body.split(/\r?\n/)) {
    if (line.startsWith("## ")) {
      flush()
      const text = line.slice(3).trim()
      blocks.push(<h2 key={blocks.length} id={anchor(text)} className="mt-10 scroll-mt-24 text-lg font-bold">{text}</h2>)
    } else if (line.startsWith("- ")) {
      if (paragraph.length) flush()
      items.push(line.slice(2))
    } else if (!line.trim()) {
      flush()
    } else {
      if (items.length) flush()
      paragraph.push(line)
    }
  }
  flush()
  return <>{blocks}</>
}
