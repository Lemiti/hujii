import { useQuery } from "@tanstack/react-query"
import { ArrowUp, Menu, Printer } from "lucide-react"
import { useEffect, type ReactNode } from "react"
import { Link, useLocation, useParams } from "react-router"

import { AntiGravity, Reveal } from "@/components/motion"
import { anchor, headings, Markdown } from "@/components/markdown"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { ErrorState, Loading, Logo } from "@/components/shared"
import { ThemeMenu } from "@/components/theme-picker"
import { ComparisonTable, PlanCards, usePaidPlans } from "@/components/plans"
import { api, type LegalDocument } from "@/lib/api"
import { date } from "@/lib/format"
import { cn } from "@/lib/utils"

const FOOTER = [
  { title: "Product", links: [["/", "Overview"], ["/pricing", "Pricing"], ["/signup", "Start free"], ["/signin", "Log in"]] },
  { title: "Legal", links: [["/legal/terms", "Terms of Service"], ["/legal/privacy", "Privacy Policy"], ["/legal/eula", "End User Licence"]] },
]

function SiteFooter() {
  return (
    <footer className="relative overflow-hidden border-t bg-muted">
      <AntiGravity count={50} />
      <div className="relative mx-auto max-w-6xl px-5 pt-14">
        <div className="grid gap-10 sm:grid-cols-[2fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-sm text-sm text-muted-foreground">
              Hujii is for employers monitoring company-owned computers. Employees must be told about the monitoring before it starts.
            </p>
          </div>
          {FOOTER.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <h2 className="text-sm font-bold">{column.title}</h2>
              <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                {column.links.map(([to, label]) => (
                  <li key={to}><Link to={to} className="hover:text-primary">{label}</Link></li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t pt-6 text-sm text-muted-foreground">
          <p>© {new Date().getFullYear()} Hujii. The day, in focus.</p>
          <Button variant="outline" size="sm" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
            Back to top <ArrowUp />
          </Button>
        </div>
        <p aria-hidden="true" className="wordmark mt-6 text-center font-heading leading-[0.8] font-extrabold select-none">Hujii</p>
      </div>
    </footer>
  )
}

export function PublicLayout({ wide, children }: { wide?: boolean; children: ReactNode }) {
  const { pathname } = useLocation()
  // Braces matter: newer browsers return a Promise from scrollTo, and React
  // would try to call it as the effect's cleanup and crash on navigation.
  useEffect(() => {
    window.scrollTo(0, 0)
    // Anonymous page count. Failing to send it must never affect the page.
    void api("/public/hit", "POST", { page: pathname }).catch(() => undefined)
  }, [pathname])

  return (
    <div className="flex min-h-svh flex-col overflow-x-clip">
      <header className="sticky top-0 z-30 border-b bg-card/80 backdrop-blur-md print:hidden">
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-5">
          <Link to="/">
            <Logo />
          </Link>
          <div className="flex items-center gap-1 sm:gap-2">
            <ThemeMenu />
            <Button asChild variant="ghost" className="hidden sm:inline-flex">
              <Link to="/pricing">Pricing</Link>
            </Button>
            <Button asChild variant="ghost" className="hidden sm:inline-flex">
              <Link to="/signin">Log in</Link>
            </Button>
            <Button asChild>
              <Link to="/signup">Start free</Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="sm:hidden" aria-label="Open menu">
                  <Menu />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                <DropdownMenuItem asChild><Link to="/pricing">Pricing</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link to="/signin">Log in</Link></DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </nav>
      </header>
      <main className={cn("w-full flex-1", !wide && "mx-auto max-w-6xl px-4 py-8 sm:px-5 sm:py-12")}>{children}</main>
      <div className="print:hidden">
        <SiteFooter />
      </div>
    </div>
  )
}

const QUESTIONS = [
  ["What happens to screenshots on the Free plan?", "They are permanently deleted after 5 hours. Screenshots taken because of a block rule are kept for 24 hours."],
  ["What if I stop paying?", "After a 3 day grace period the Free limits apply, and screenshots older than those limits are deleted. Export anything you need first."],
  ["What happens to computers above the limit?", "Computers you already enrolled keep reporting. You cannot add more until you are within your plan."],
  ["How do I pay?", "Monthly, in Ethiopian birr, from the Billing page after you sign in."],
]

export function Pricing() {
  const paid = usePaidPlans()
  return (
    <PublicLayout>
      <div className="text-center">
        <p className="rise text-xs font-bold tracking-[0.2em] text-primary uppercase">Pricing</p>
        <h1 className="rise mt-3 text-3xl font-extrabold text-balance sm:text-5xl">{paid ? "Start free. Pay when the day gets bigger." : "Every plan is free during early access."}</h1>
        <p className="mx-auto mt-4 max-w-xl text-muted-foreground">{paid ? "Every account starts on Free. One flat price per company, paid monthly, with no charge per person." : "Every account starts on Free. Start any paid plan from the Billing page at no cost for now."}</p>
      </div>
      <div className="mt-12">
        <PlanCards
          action={(id) => (
            <Button asChild className="w-full" variant={id === "business" ? "default" : "outline"}>
              <Link to="/signup">{id === "free" || !paid ? "Start free" : "Start free, upgrade later"}</Link>
            </Button>
          )}
        />
      </div>
      <Reveal className="mt-14">
        <ComparisonTable />
      </Reveal>
      <div className="mt-14 grid gap-4 md:grid-cols-2">
        {QUESTIONS.map(([question, text]) => [question, !paid && question === "How do I pay?" ? "You don't, for now. Sign in, open the Billing page and start any plan free." : text]).map(([question, answer], index) => (
          <Reveal key={question} delay={index * 70}>
            <div className="h-full rounded-2xl border bg-card p-5">
              <h2 className="font-bold">{question}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{answer}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </PublicLayout>
  )
}
const DOCUMENTS = [["terms", "Terms"], ["privacy", "Privacy"], ["eula", "EULA"]]

export function Legal() {
  const { document: slug = "terms" } = useParams()
  const page = useQuery({ queryKey: ["legal", slug], queryFn: () => api<LegalDocument>(`/public/legal/${slug}`) })

  return (
    <PublicLayout>
      <nav aria-label="Legal documents" className="flex flex-wrap gap-2 print:hidden">
        {DOCUMENTS.map(([id, label]) => (
          <Button key={id} asChild size="sm" variant={slug === id ? "default" : "outline"}>
            <Link to={`/legal/${id}`}>{label}</Link>
          </Button>
        ))}
      </nav>
      <div className="mt-8">
        {page.isError ? (
          <ErrorState error={page.error} retry={() => page.refetch()} />
        ) : !page.data ? (
          <Loading rows={8} />
        ) : (
          <div className="grid gap-10 lg:grid-cols-[14rem_1fr]">
            <aside className="hidden lg:block print:hidden">
              <nav aria-label="On this page" className="sticky top-24 space-y-1.5 text-sm text-muted-foreground">
                {headings(page.data.body).map((heading) => (
                  <button
                    key={heading}
                    type="button"
                    className="block text-left hover:text-primary"
                    onClick={() => document.getElementById(anchor(heading))?.scrollIntoView({ behavior: "smooth" })}
                  >
                    {heading}
                  </button>
                ))}
              </nav>
            </aside>
            <article className="max-w-2xl">
              <h1 className="text-3xl font-extrabold sm:text-4xl">{page.data.title}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                <span>Last updated {date(page.data.updated_at)} · version {page.data.version}</span>
                <Button size="sm" variant="ghost" className="print:hidden" onClick={() => window.print()}>
                  <Printer /> Print
                </Button>
              </div>
              <Markdown body={page.data.body} />
            </article>
          </div>
        )}
      </div>
    </PublicLayout>
  )
}
