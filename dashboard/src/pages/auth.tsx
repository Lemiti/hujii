import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ArrowRight, Ban, BarChart3, Building2, Camera, Check, Eye, EyeOff, Loader2, Lock, Mail, User, type LucideIcon } from "lucide-react"
import { useState, type CSSProperties, type FormEvent, type ReactNode } from "react"
import { Link, useNavigate } from "react-router"

import { AntiGravity } from "@/components/motion"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Logo } from "@/components/shared"
import { ThemeMenu } from "@/components/theme-picker"
import { ApiError, api, setSession, type Session } from "@/lib/api"
import { cn } from "@/lib/utils"

const HIGHLIGHTS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Camera, title: "See the work day", text: "Apps in use, active time and screenshots in one place." },
  { icon: Ban, title: "Block distractions", text: "Close the apps and sites you choose." },
  { icon: BarChart3, title: "Clear reports", text: "Daily totals for each person and the whole team." },
]

const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties

/** The petrol panel beside the form on wide screens. */
function BrandPanel() {
  return (
    <aside className="relative hidden overflow-hidden bg-deep p-12 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
      <div aria-hidden="true" className="absolute -top-32 -left-24 size-112 rounded-full bg-[#2fa3b5]/30 blur-3xl" />
      <div aria-hidden="true" className="absolute -right-24 -bottom-32 size-112 rounded-full bg-[#f2b441]/20 blur-3xl" />
      <AntiGravity count={40} />

      <Link to="/" className="relative self-start">
        <Logo className="[&_.fill-primary]:fill-white" />
      </Link>

      <div className="relative max-w-md">
        <h2 className="rise text-4xl leading-tight font-extrabold xl:text-5xl">
          The day, <span className="text-[#f2b441]">in focus.</span>
        </h2>
        <ul className="mt-10 space-y-4">
          {HIGHLIGHTS.map(({ icon: Icon, title, text }, index) => (
            <li
              key={title}
              className="rise flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm"
              style={delay(120 + index * 110)}
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10 text-[#f2b441]">
                <Icon className="size-5" />
              </span>
              <span>
                <span className="block font-semibold">{title}</span>
                <span className="mt-0.5 block text-sm text-white/70">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <p className="relative text-sm text-white/60">For company-owned computers. Employees are told before monitoring starts.</p>
    </aside>
  )
}

function AuthLayout({ title, subtitle, footer, children }: { title: string; subtitle: string; footer: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <BrandPanel />
      <main className="hero-glow relative flex flex-col px-5 py-4 sm:px-8">
        <header className="flex items-center justify-between gap-3">
          <Link to="/" className="lg:invisible">
            <Logo />
          </Link>
          <ThemeMenu />
        </header>
        <div className="grid flex-1 place-items-center py-8">
          <div className="rise w-full max-w-md">
            <h1 className="text-3xl font-extrabold sm:text-4xl">{title}</h1>
            <p className="mt-2 text-muted-foreground">{subtitle}</p>
            <div className="mt-8 rounded-2xl border bg-card/85 p-5 shadow-xl shadow-primary/5 backdrop-blur-sm sm:p-7">{children}</div>
            <p className="mt-6 text-center text-sm text-muted-foreground">{footer}</p>
          </div>
        </div>
      </main>
    </div>
  )
}

/** A labelled input with a leading icon. Password fields get a show/hide button. */
function Field({ label, icon: Icon, className, ...props }: { label: string; icon: LucideIcon } & React.ComponentProps<typeof Input>) {
  const [shown, setShown] = useState(false)
  const secret = props.type === "password"
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={props.name}>{label}</Label>
      <div className="group relative">
        <Icon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary" />
        <Input
          id={props.name}
          required
          {...props}
          type={secret && shown ? "text" : props.type}
          className={cn("h-11 rounded-xl bg-card pl-10", secret && "pr-11")}
        />
        {secret && (
          <button
            type="button"
            className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground hover:text-foreground"
            onClick={() => setShown(!shown)}
            aria-label={shown ? "Hide password" : "Show password"}
          >
            {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </div>
    </div>
  )
}

function Submit({ pending, disabled, label, busyLabel }: { pending: boolean; disabled?: boolean; label: string; busyLabel: string }) {
  return (
    <Button className="group h-11 w-full rounded-xl text-base" disabled={disabled || pending}>
      {pending ? (
        <>
          <Loader2 className="animate-spin" /> {busyLabel}
        </>
      ) : (
        <>
          {label} <ArrowRight className="transition-transform group-hover:translate-x-1" />
        </>
      )}
    </Button>
  )
}

function Failure({ error }: { error: Error | null }) {
  if (!error) return null
  return (
    <Alert variant="destructive" className="swap">
      <AlertDescription>{error.message}</AlertDescription>
    </Alert>
  )
}

const switchLink = "font-semibold text-primary underline-offset-4 hover:underline"

function useSignedIn() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  return (session: Session) => {
    queryClient.clear()
    setSession(session)
    navigate(session.role === "super" ? "/admin" : "/app")
  }
}

export function SignIn() {
  const signedIn = useSignedIn()
  const login = useMutation({
    // One form for both kinds of account: company first, then platform admin.
    mutationFn: async (body: Record<string, unknown>): Promise<Session> => {
      try {
        const { token } = await api<{ token: string }>("/auth/company/login", "POST", body)
        return { token, role: "company" }
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) throw error
        const { token } = await api<{ token: string }>("/super/login", "POST", body)
        return { token, role: "super" }
      }
    },
    onSuccess: signedIn,
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    login.mutate(Object.fromEntries(new FormData(event.currentTarget)))
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to your Hujii console."
      footer={<>New to Hujii? <Link className={switchLink} to="/signup">Create an account</Link></>}
    >
      <form onSubmit={submit} className="space-y-5">
        <Field label="Email" icon={Mail} name="email" type="email" autoComplete="username" placeholder="you@company.com" />
        <Field label="Password" icon={Lock} name="password" type="password" autoComplete="current-password" placeholder="Your password" />
        <Failure error={login.error} />
        <Submit pending={login.isPending} label="Sign in" busyLabel="Signing in…" />
      </form>
    </AuthLayout>
  )
}

export function SignUp() {
  const signedIn = useSignedIn()
  const [accepted, setAccepted] = useState(false)
  const [password, setPassword] = useState("")
  const longEnough = password.length >= 8
  const signup = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<{ token: string }>("/auth/company/signup", "POST", body),
    onSuccess: ({ token }) => signedIn({ token, role: "company" }),
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (accepted) signup.mutate(Object.fromEntries(new FormData(event.currentTarget)))
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Set up your company and add your first computer."
      footer={<>Already have an account? <Link className={switchLink} to="/signin">Log in</Link></>}
    >
      <form onSubmit={submit} className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2 sm:gap-3">
          <Field label="Company name" icon={Building2} name="company_name" autoComplete="organization" placeholder="Acme Logistics" />
          <Field label="Your name" icon={User} name="admin_name" autoComplete="name" placeholder="Amara Tesfaye" />
        </div>
        <Field label="Work email" icon={Mail} name="email" type="email" autoComplete="username" placeholder="you@company.com" />
        <div>
          <Field
            label="Password"
            icon={Lock}
            name="password"
            type="password"
            minLength={8}
            autoComplete="new-password"
            placeholder="Create a password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <p className={cn("mt-2 flex items-center gap-1.5 text-xs", longEnough ? "text-success" : "text-muted-foreground")}>
            <Check className={cn("size-3.5", !longEnough && "opacity-40")} /> At least 8 characters
          </p>
        </div>
        <div className="flex items-start gap-3 rounded-xl bg-muted p-3.5">
          <Checkbox id="eula" className="bg-card" checked={accepted} onCheckedChange={(value) => setAccepted(value === true)} />
          <Label htmlFor="eula" className="block text-sm leading-snug font-normal">
            I am authorised to deploy employee monitoring at this company, will tell employees about it, and have read the{" "}
            <Link to="/legal/eula" target="_blank" className="text-primary underline">EULA</Link>.
          </Label>
        </div>
        <Failure error={signup.error} />
        <Submit pending={signup.isPending} disabled={!accepted} label="Create account" busyLabel="Creating…" />
      </form>
    </AuthLayout>
  )
}
