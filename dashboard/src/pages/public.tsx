import { Ban, Check, Images, Menu, MonitorSmartphone } from "lucide-react"
import type { ReactNode } from "react"
import { Link, useParams } from "react-router"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Logo } from "@/components/shared"
import { ThemeMenu } from "@/components/theme-picker"
import { PLANS } from "@/lib/api"

function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b bg-card">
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
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-5 sm:py-12">{children}</main>
      <footer className="border-t bg-muted">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-4 px-5 py-8 text-sm text-muted-foreground">
          <p className="max-w-lg">
            Hujii is for employers monitoring company-owned computers. Employees must be told about the monitoring before it starts.
          </p>
          <div className="flex flex-wrap gap-4 font-medium text-primary">
            <Link to="/legal/terms">Terms</Link>
            <Link to="/legal/privacy">Privacy</Link>
            <Link to="/legal/eula">EULA</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

const FEATURES = [
  { icon: MonitorSmartphone, title: "Activity tracking", text: "See which application and window was in use on each enrolled company computer, and how much of the day was active or idle." },
  { icon: Images, title: "Screenshots", text: "Periodic, on-demand and block-event screenshots give managers context when reviewing work." },
  { icon: Ban, title: "App blocking", text: "Company-wide block rules close distracting or unsafe applications on every enrolled computer." },
]

export function Landing() {
  return (
    <PublicLayout>
      <h1 className="max-w-3xl text-3xl font-extrabold text-balance sm:text-4xl lg:text-5xl">Know how your team spends its time at work</h1>
      <p className="mt-5 max-w-2xl text-base sm:text-lg text-muted-foreground">
        Hujii gives owners activity records, screenshots and an active-time score for every company computer. Set it up once per computer.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Button asChild size="lg">
          <Link to="/signup">Start free trial</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link to="/pricing">See pricing</Link>
        </Button>
      </div>
      <div className="mt-10 grid gap-5 sm:mt-14 md:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <Card key={title}>
            <CardContent>
              <span className="inline-grid size-10 place-items-center rounded-lg bg-accent text-accent-foreground">
                <Icon className="size-5" />
              </span>
              <h2 className="mt-4 font-bold">{title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </PublicLayout>
  )
}

export function Pricing() {
  return (
    <PublicLayout>
      <h1 className="text-3xl font-extrabold sm:text-4xl">Simple monthly pricing</h1>
      <p className="mt-3 text-muted-foreground">One flat price per company, paid monthly with Chapa or SantimPay.</p>
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {PLANS.map((plan) => (
          <Card key={plan.id} className={plan.id === "business" ? "ring-2 ring-primary" : undefined}>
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

const LEGAL: Record<string, { title: string; sections: [string, string][] }> = {
  terms: {
    title: "Terms of Service",
    sections: [
      ["The service", "Hujii records activity on computers that a company owns and enrolls, and shows it to that company's administrators."],
      ["Your responsibilities", "You may only enroll computers your company owns or is authorised to manage. Before enrolling a computer you must tell the people who use it what is collected and why, and obtain any consent your local law requires."],
      ["Acceptable use", "You may not install the Hujii agent secretly, on personal computers, or to monitor anyone who is not working for your company."],
      ["Suspension", "Accounts used in breach of these terms may be suspended."],
    ],
  },
  privacy: {
    title: "Privacy Policy",
    sections: [
      ["What is collected", "The name of the application in the foreground and its window title, how much time was active or idle, counts of key presses and mouse clicks, periodic screenshots of the primary screen, and the computer's name and operating system."],
      ["What is not collected", "Which keys were pressed, the content of typed text, microphone, camera and location are not recorded. Note that screenshots and window titles can show whatever is on screen at that moment."],
      ["Who can see it", "Administrators of the company that enrolled the computer. Hujii platform administrators can see account and usage counts."],
      ["Your rights", "Ask your employer for access to, correction of, or deletion of data about you."],
    ],
  },
  eula: {
    title: "End User Licence Agreement",
    sections: [
      ["Licence", "You may install the Hujii agent on company computers covered by your subscription or trial."],
      ["Notice to employees", "The agent shows what it collects when it is set up and stays visible in the system tray while running. You must not modify it to hide this."],
      ["No warranty", "The software is provided as is. Block rules force-close applications, and unsaved work in them is lost."],
    ],
  },
}

export function Legal() {
  const { document = "terms" } = useParams()
  const content = LEGAL[document] ?? LEGAL.terms
  return (
    <PublicLayout>
      <article className="max-w-2xl">
        <h1 className="text-3xl font-extrabold">{content.title}</h1>
        <p className="mt-2 text-sm text-warning">Draft text. Have it reviewed by a lawyer before offering the service.</p>
        {content.sections.map(([heading, body]) => (
          <section key={heading} className="mt-8">
            <h2 className="text-lg font-bold">{heading}</h2>
            <p className="mt-2 text-muted-foreground">{body}</p>
          </section>
        ))}
      </article>
    </PublicLayout>
  )
}
