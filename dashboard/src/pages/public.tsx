import { useQuery } from "@tanstack/react-query"
import { ArrowUp, Check, Menu, Printer } from "lucide-react"
import { useEffect, type ReactNode } from "react"
import { Link, useLocation, useParams } from "react-router"

import { AntiGravity } from "@/components/motion"
import { anchor, headings, Markdown } from "@/components/markdown"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { ErrorState, Loading, Logo } from "@/components/shared"
import { ThemeMenu } from "@/components/theme-picker"
import { api, PLANS, type LegalDocument } from "@/lib/api"
import { date } from "@/lib/format"
import { cn } from "@/lib/utils"

const FOOTER = [
  { title: "Product", links: [["/", "Overview"], ["/pricing", "Pricing"], ["/signup", "Start free trial"], ["/signin", "Log in"]] },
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
              <Link to="/signup">Start free trial</Link>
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

export function Pricing() {
  return (
    <PublicLayout>
      <h1 className="rise text-3xl font-extrabold sm:text-4xl">Simple monthly pricing</h1>
      <p className="mt-3 text-muted-foreground">One flat price per company, paid monthly with Chapa or SantimPay.</p>
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {PLANS.map((plan, index) => (
          <Card key={plan.id} className={cn("rise lift", plan.id === "business" && "ring-2 ring-primary")} style={{ animationDelay: `${index * 90}ms` }}>
            <CardContent className="space-y-4">
              <div>
                <h2 className="text-xl font-bold">{plan.name}</h2>
                <p className="text-sm text-muted-foreground">{plan.blurb}</p>
              </div>
              <p>
                <span className="font-heading text-4xl font-extrabold">{plan.etb.toLocaleString()}</span>{" "}
                <span className="text-sm text-muted-foreground">ETB / month</span>
              </p>
              <ul className="space-y-2 text-sm">
                {["Activity tracking", "Screenshots", "Block rules", "Reports"].map((feature) => (
                  <li key={feature} className="flex items-center gap-2">
                    <Check className="size-4 text-success" /> {feature}
                  </li>
                ))}
              </ul>
              <Button asChild className="w-full" variant={plan.id === "business" ? "default" : "outline"}>
                <Link to="/signup">Choose {plan.name}</Link>
              </Button>
            </CardContent>
          </Card>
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
