import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState, type FormEvent, type ReactNode } from "react"
import { Link, useNavigate } from "react-router"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Logo } from "@/components/shared"
import { ThemeMenu } from "@/components/theme-picker"
import { ApiError, api, setSession, type Session } from "@/lib/api"

function AuthLayout({ title, footer, children }: { title: string; footer: ReactNode; children: ReactNode }) {
  return (
    <div className="relative grid min-h-svh place-items-center p-4">
      <div className="absolute top-4 right-4">
        <ThemeMenu />
      </div>
      <div className="w-full max-w-md space-y-5">
        <Link to="/" className="flex justify-center">
          <Logo />
        </Link>
        <Card>
          <CardContent className="space-y-5">
            <h1 className="text-2xl font-bold">{title}</h1>
            {children}
          </CardContent>
        </Card>
        <p className="text-center text-sm text-muted-foreground">{footer}</p>
      </div>
    </div>
  )
}

function Field({ label, ...props }: { label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-2">
      <Label htmlFor={props.name}>{label}</Label>
      <Input id={props.name} required {...props} />
    </div>
  )
}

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
    <AuthLayout title="Sign in" footer={<>New to Hujii? <Link className="font-semibold text-primary" to="/signup">Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email" name="email" type="email" autoComplete="username" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
        {login.isError && (
          <Alert variant="destructive">
            <AlertDescription>{login.error.message}</AlertDescription>
          </Alert>
        )}
        <Button className="w-full" disabled={login.isPending}>
          {login.isPending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </AuthLayout>
  )
}

export function SignUp() {
  const signedIn = useSignedIn()
  const [accepted, setAccepted] = useState(false)
  const signup = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<{ token: string }>("/auth/company/signup", "POST", body),
    onSuccess: ({ token }) => signedIn({ token, role: "company" }),
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (accepted) signup.mutate(Object.fromEntries(new FormData(event.currentTarget)))
  }

  return (
    <AuthLayout title="Create your Hujii account" footer={<>Already have an account? <Link className="font-semibold text-primary" to="/signin">Log in</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Company name" name="company_name" />
        <Field label="Your name" name="admin_name" autoComplete="name" />
        <Field label="Work email" name="email" type="email" autoComplete="username" />
        <Field label="Password" name="password" type="password" minLength={8} autoComplete="new-password" />
        <div className="flex items-start gap-3">
          <Checkbox id="eula" checked={accepted} onCheckedChange={(value) => setAccepted(value === true)} />
          <Label htmlFor="eula" className="block text-sm leading-snug font-normal">
            I am authorised to deploy employee monitoring at this company, will tell employees about it, and have read the{" "}
            <Link to="/legal/eula" target="_blank" className="text-primary underline">EULA</Link>.
          </Label>
        </div>
        {signup.isError && (
          <Alert variant="destructive">
            <AlertDescription>{signup.error.message}</AlertDescription>
          </Alert>
        )}
        <Button className="w-full" disabled={!accepted || signup.isPending}>
          {signup.isPending ? "Creating…" : "Create account"}
        </Button>
      </form>
    </AuthLayout>
  )
}
