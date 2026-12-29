import {
  AppWindow,
  Ban,
  BarChart3,
  Camera,
  Check,
  Clock,
  Download,
  KeyRound,
  MousePointerClick,
  ShieldCheck,
  Timer,
  UserPlus,
  X,
} from "lucide-react"
import { useState, type CSSProperties } from "react"
import { Link } from "react-router"

import { AntiGravity, CountUp, Reveal, useScrollProgress } from "@/components/motion"
import { Button } from "@/components/ui/button"
import { Logo } from "@/components/shared"
import { cn } from "@/lib/utils"
import { PublicLayout } from "@/pages/public"

const vars = (values: Record<string, string | number>) => values as CSSProperties

const Eyebrow = ({ children }: { children: string }) => (
  <p className="text-xs font-bold tracking-[0.2em] text-primary uppercase">{children}</p>
)

// ── Hero ────────────────────────────────────────────────────────────────────

const BARS = [38, 62, 55, 80, 72, 90, 46, 68, 84, 58]

function Hero() {
  const ref = useScrollProgress<HTMLElement>("pass")
  return (
    <section ref={ref} className="relative overflow-hidden">
      <div aria-hidden="true" className="hero-glow absolute inset-0" />
      <AntiGravity />
      <div className="relative mx-auto max-w-6xl px-5 pt-16 pb-20 text-center sm:pt-28">
        <p className="rise mx-auto inline-flex items-center gap-2 rounded-full border bg-card/80 px-4 py-1.5 text-xs font-semibold backdrop-blur">
          <span className="size-2 animate-pulse rounded-full bg-brand" /> The day, in focus
        </p>
        <h1 className="rise mx-auto mt-6 max-w-4xl text-4xl leading-[1.05] font-extrabold text-balance sm:text-6xl lg:text-7xl" style={vars({ "--delay": "80ms" })}>
          Know how your team spends <span className="shine">its time at work</span>
        </h1>
        <p className="rise mx-auto mt-6 max-w-2xl text-base text-muted-foreground sm:text-lg" style={vars({ "--delay": "160ms" })}>
          Hujii turns every company computer into a clear, honest picture of the working day: the apps in use, active and
          idle time, screenshots for context, and rules that keep distractions closed.
        </p>
        <div className="rise mt-8 flex flex-col justify-center gap-3 sm:flex-row" style={vars({ "--delay": "240ms" })}>
          <Button asChild size="lg">
            <Link to="/signup">Start free trial</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <a href="#how">See how it works</a>
          </Button>
        </div>

        {/* A picture of the product that straightens up as the page scrolls. */}
        <div className="mx-auto mt-16 max-w-3xl perspective-distant" aria-hidden="true">
          <div className="hero-tilt rounded-2xl border bg-card p-4 text-left shadow-2xl sm:p-6">
            <div className="flex items-center justify-between">
              <Logo />
              <span className="rounded-full bg-success/12 px-3 py-1 text-xs font-semibold text-success">Example day</span>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-3">
              {[["Active", "6h 12m"], ["Idle", "48m"], ["Blocked", "3"]].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-muted p-3">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="font-heading text-lg font-bold sm:text-2xl">{value}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex h-32 items-end gap-1.5 sm:gap-3">
              {BARS.map((height, index) => (
                <span
                  key={index}
                  className={cn("grow-bar flex-1 rounded-t-md", index === 5 ? "bg-brand" : "bg-primary")}
                  style={vars({ height: `${height}%`, "--delay": `${400 + index * 70}ms` })}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

// ── Horizontal ribbon ───────────────────────────────────────────────────────

const RIBBON = ["Active time", "Window titles", "Screenshots", "Block rules", "Reports", "CSV export", "On-demand capture", "Offline cache", "Per-person view"]

function Ribbon({ reverse }: { reverse?: boolean }) {
  return (
    <div className="flex overflow-hidden py-2" aria-hidden={reverse}>
      <ul className={cn("marquee flex shrink-0", reverse && "backwards")}>
        {[...RIBBON, ...RIBBON].map((item, index) => (
          <li key={index} className="mr-3 flex items-center gap-2 rounded-full border bg-card px-5 py-2 text-sm font-semibold whitespace-nowrap" aria-hidden={index >= RIBBON.length}>
            <span className={cn("size-2 rounded-full", index % 3 ? "bg-primary" : "bg-brand")} /> {item}
          </li>
        ))}
      </ul>
    </div>
  )
}

// ── Stats ───────────────────────────────────────────────────────────────────

const STATS = [
  { value: 30, unit: "s", label: "between samples of the app in use, while someone is working" },
  { value: 5, unit: " min", label: "between routine screenshots, plus any you request" },
  { value: 2, unit: "s", label: "between checks for blocked apps" },
  { value: 0, unit: "", label: "keys or typed text recorded. Only how many, never which" },
]

function Stats() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-20">
      <Reveal className="max-w-2xl">
        <Eyebrow>By the numbers</Eyebrow>
        <h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">Precise about what it sees. Just as precise about what it doesn’t.</h2>
      </Reveal>
      <dl className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STATS.map((stat, index) => (
          <Reveal key={stat.label} delay={index * 90} from="zoom">
            <div className="lift h-full rounded-2xl border bg-card p-6">
              <dt className="sr-only">{stat.label}</dt>
              <dd>
                <p className="font-heading text-5xl font-extrabold text-primary tabular-nums">
                  <CountUp to={stat.value} />
                  <span className="text-2xl">{stat.unit}</span>
                </p>
                <p className="mt-3 text-sm text-muted-foreground" aria-hidden="true">{stat.label}</p>
              </dd>
            </div>
          </Reveal>
        ))}
      </dl>
    </section>
  )
}

// ── Purpose: words light up as you scroll ───────────────────────────────────

const PURPOSE =
  "Work has moved onto screens, and most owners can only guess where the hours go. Hujii exists to replace guessing with a fair record that the company and the employee can both understand. The goal is not to watch people. It is to protect focus, settle questions with facts, and be open about it from the first minute."

function Purpose() {
  const ref = useScrollProgress<HTMLElement>("pin")
  const words = PURPOSE.split(" ")
  return (
    <section ref={ref} className="purpose relative h-[220svh]" aria-labelledby="purpose-title">
      <div className="sticky top-0 flex h-svh items-center">
        <div className="mx-auto max-w-4xl px-5">
          <h2 id="purpose-title" className="text-xs font-bold tracking-[0.2em] text-primary uppercase">Why Hujii exists</h2>
          <p className="mt-6 font-heading text-2xl leading-snug font-bold sm:text-4xl">
            {words.map((word, index) => (
              <span key={index} className="lit" style={vars({ "--i": index, "--n": words.length })}>
                {word}{" "}
              </span>
            ))}
          </p>
        </div>
      </div>
    </section>
  )
}

// ── How it works: scrolls sideways ──────────────────────────────────────────

const STEPS = [
  { icon: UserPlus, title: "Create your company", text: "Sign up, start your trial and add the people whose company computers you manage." },
  { icon: KeyRound, title: "Get a one-time code", text: "Each computer is linked with its own code, valid for 15 minutes." },
  { icon: Download, title: "Install the agent", text: "Run the installer on Windows, enter the code, and the person reads exactly what is collected before agreeing." },
  { icon: BarChart3, title: "See the day clearly", text: "Activity, screenshots and reports arrive in your console. Pause rules or remove a computer whenever you like." },
]

function HowItWorks() {
  const ref = useScrollProgress<HTMLElement>("pin")
  return (
    <section ref={ref} id="how" className="sideways relative scroll-mt-16 bg-muted">
      <div className="sideways-window flex flex-col justify-center overflow-hidden py-16">
        <div className="mx-auto w-full max-w-6xl px-5">
          <Eyebrow>How it works</Eyebrow>
          <h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">From sign-up to insight in four steps</h2>
        </div>
        <ol className="sideways-track mt-10 gap-5 px-5">
          {STEPS.map(({ icon: Icon, title, text }, index) => (
            <li key={title} className="sideways-card relative overflow-hidden rounded-3xl border bg-card p-8">
              <span aria-hidden="true" className="absolute -top-6 right-3 font-heading text-[9rem] leading-none font-extrabold text-primary/8">{index + 1}</span>
              <span className="inline-grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground">
                <Icon className="size-6" />
              </span>
              <h3 className="mt-10 text-2xl font-bold">{title}</h3>
              <p className="mt-3 text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
        <div className="sideways-bar mx-auto mt-10 h-1.5 w-52 overflow-hidden rounded-full bg-border" aria-hidden="true">
          <div />
        </div>
      </div>
    </section>
  )
}

// ── Signals: things in orbit ────────────────────────────────────────────────

const ORBITS = [
  { size: 55, time: 28, icons: [AppWindow, Clock, Camera] },
  { size: 92, time: 46, icons: [Ban, MousePointerClick, BarChart3, Timer] },
]

const SEES = ["Which app and window is in front", "Active and idle time", "How many key presses and clicks", "Screenshots of the primary screen"]
const NEVER = ["Which keys you pressed or what you typed", "Microphone, camera or location", "The contents of your files", "Anything without a visible tray icon and a notice first"]

function Signals() {
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-14 px-5 py-24 lg:grid-cols-2">
      <Reveal from="zoom">
        <div className="@container relative mx-auto aspect-square w-full max-w-md" aria-hidden="true">
          {ORBITS.map((orbit, ring) => (
            <div
              key={orbit.size}
              className={cn("orbit absolute rounded-full border border-dashed border-primary/30", ring === 1 && "backwards")}
              style={vars({ inset: `${(100 - orbit.size) / 2}%`, "--time": `${orbit.time}s` })}
            >
              {orbit.icons.map((Icon, index) => (
                <span key={index} className="absolute inset-0" style={vars({ rotate: `${(360 / orbit.icons.length) * index}deg` })}>
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2">
                    {/* Spin the other way so each icon stays upright. */}
                    <span style={vars({ rotate: `${(-360 / orbit.icons.length) * index}deg`, display: "block" })}>
                      <span
                        className={cn("orbit grid size-12 place-items-center rounded-2xl border bg-card text-primary shadow-lg", ring === 0 && "backwards")}
                        style={vars({ "--time": `${orbit.time}s` })}
                      >
                        <Icon className="size-5" />
                      </span>
                    </span>
                  </span>
                </span>
              ))}
            </div>
          ))}
          <div className="absolute inset-[36%] grid place-items-center rounded-full bg-card shadow-xl ring-8 ring-accent">
            <Logo className="scale-90 text-base" />
          </div>
        </div>
      </Reveal>
      <div>
        <Reveal from="right">
          <Eyebrow>Open by design</Eyebrow>
          <h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">Everything it collects, in plain words</h2>
        </Reveal>
        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          {[{ title: "It records", list: SEES, Icon: Check, tone: "text-success" }, { title: "It never records", list: NEVER, Icon: X, tone: "text-destructive" }].map(({ title, list, Icon, tone }, column) => (
            <Reveal key={title} from="right" delay={column * 150}>
              <h3 className="font-bold">{title}</h3>
              <ul className="mt-3 space-y-3 text-sm text-muted-foreground">
                {list.map((item) => (
                  <li key={item} className="flex gap-2"><Icon className={cn("mt-0.5 size-4 shrink-0", tone)} /> {item}</li>
                ))}
              </ul>
            </Reveal>
          ))}
        </div>
        <Reveal from="up">
          <p className="mt-6 text-sm text-muted-foreground">Screenshots and window titles show whatever is on screen at that moment, which is why people are told before it starts.</p>
        </Reveal>
      </div>
    </section>
  )
}

// ── Users: a wheel turned by scrolling ──────────────────────────────────────

const USERS = [
  { name: "Owners", title: "See the whole company at a glance", text: "How many computers are working, where the hours go and which days run heavy, without walking the floor.", points: ["Company-wide overview", "Flat monthly price in ETB", "Reports you can export"] },
  { name: "Managers", title: "Review work with context, not hunches", text: "Look at a person’s day, request a screenshot when something needs checking, and keep distracting apps closed.", points: ["Timeline for each person", "Screenshots on demand", "Company block rules"] },
  { name: "Employees", title: "Know exactly what is recorded", text: "A clear notice before anything starts, a tray icon while it runs, and no record of what you type.", points: ["Notice and consent first", "Always visible", "Rights set out in the privacy policy"] },
  { name: "Remote teams", title: "Stay accountable from anywhere", text: "Computers report over the internet and hold records while offline, then send them when the connection returns.", points: ["Works across locations", "Offline cache", "Online status at a glance"] },
]

function Users() {
  const [active, setActive] = useState(0)
  const ref = useScrollProgress<HTMLElement>("pin", (p) => setActive(Math.min(USERS.length - 1, Math.floor(p * USERS.length))))

  const jump = (index: number) => {
    const section = ref.current
    if (!section) return
    const travel = section.offsetHeight - window.innerHeight
    window.scrollTo({ top: section.offsetTop + (travel * (index + 0.5)) / USERS.length, behavior: "smooth" })
  }
  const user = USERS[active]

  return (
    <section ref={ref} className="relative h-[320svh] bg-deep text-white" aria-labelledby="users-title">
      <div className="sticky top-0 flex h-svh items-center overflow-hidden">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-8 px-5 lg:grid-cols-2">
          <div className="relative mx-auto aspect-square w-full max-w-[min(26rem,42svh,68vw)] lg:max-w-md">
            <div className="absolute inset-[8%] rounded-full border border-white/15" />
            <div className="absolute inset-[26%] rounded-full border border-dashed border-white/15" />
            <div className="wheel absolute inset-0" style={vars({ rotate: `${-active * 90}deg` })}>
              {USERS.map((item, index) => (
                <div key={item.name} className="absolute inset-0" style={vars({ rotate: `${index * 90}deg` })}>
                  <button
                    type="button"
                    onClick={() => jump(index)}
                    aria-pressed={index === active}
                    className={cn(
                      "wheel absolute top-[8%] left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border px-4 py-2 text-sm font-bold whitespace-nowrap",
                      index === active ? "scale-110 border-brand bg-brand text-[#13201f]" : "border-white/20 bg-deep text-white/70"
                    )}
                    style={vars({ rotate: `${(active - index) * 90}deg` })}
                  >
                    {item.name}
                  </button>
                </div>
              ))}
            </div>
            <div className="absolute inset-0 grid place-items-center text-center">
              <p className="font-heading text-5xl font-extrabold text-white/90">0{active + 1}</p>
            </div>
          </div>
          <div>
            <h2 id="users-title" className="text-xs font-bold tracking-[0.2em] text-brand uppercase">Who it is for</h2>
            <div key={user.name} className="swap mt-4" aria-live="polite">
              <h3 className="text-2xl font-extrabold text-balance sm:text-4xl">{user.title}</h3>
              <p className="mt-4 text-white/75 sm:text-lg">{user.text}</p>
              <ul className="mt-6 space-y-2 text-sm">
                {user.points.map((point) => (
                  <li key={point} className="flex items-center gap-2"><ShieldCheck className="size-4 text-brand" /> {point}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

// ── Closing call ────────────────────────────────────────────────────────────

function Closing() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-24">
      <Reveal from="zoom">
        <div className="relative overflow-hidden rounded-3xl bg-primary px-6 py-16 text-center text-primary-foreground">
          <div aria-hidden="true" className="ring-spin absolute -top-40 -right-32 size-96 rounded-full border-[3rem] border-current opacity-10" />
          <div aria-hidden="true" className="ring-spin absolute -bottom-48 -left-32 size-112 rounded-full border-[1.5rem] border-dashed border-current opacity-10 backwards" />
          <h2 className="relative text-3xl font-extrabold text-balance sm:text-5xl">Bring the day into focus</h2>
          <p className="relative mx-auto mt-4 max-w-xl opacity-85">Set up your company, link your first computer and see the first records within a minute.</p>
          <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" variant="secondary">
              <Link to="/signup">Start free trial</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-current bg-transparent">
              <Link to="/pricing">See pricing</Link>
            </Button>
          </div>
        </div>
      </Reveal>
    </section>
  )
}

export function Landing() {
  return (
    <PublicLayout wide>
      <Hero />
      <div className="-rotate-1 space-y-1 py-4">
        <Ribbon />
        <Ribbon reverse />
      </div>
      <Stats />
      <Purpose />
      <HowItWorks />
      <Signals />
      <Users />
      <Closing />
    </PublicLayout>
  )
}
