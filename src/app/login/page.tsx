'use client'

import { KeyRound, Loader2, TriangleAlert, Zap } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { Suspense, useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { loginAction, type LoginState } from './actions'

const INITIAL: LoginState = {}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginCard />
    </Suspense>
  )
}

function LoginCard() {
  const searchParams = useSearchParams()
  const redirect = searchParams.get('redirect') ?? '/'
  const [state, formAction, isPending] = useActionState(loginAction, INITIAL)

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6 py-6">
      <div className="flex items-center gap-2.5">
        <span className="flex size-10 items-center justify-center rounded-xl bg-foreground text-background">
          <Zap className="size-5" />
        </span>
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Sign in to Surge</h1>
          <p className="text-xs text-muted-foreground">Web client</p>
        </div>
      </div>

      <section className="rounded-2xl border bg-card p-6 shadow-sm">
        <form action={formAction} className="flex flex-col gap-4">
          <input type="hidden" name="redirect" value={redirect} />

          <div className="flex flex-col gap-2">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              name="username"
              autoComplete="username"
              autoFocus
              required
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>

          {state.error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
            >
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
              {state.error}
            </p>
          )}

          <Button type="submit" disabled={isPending}>
            {isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <KeyRound className="size-4" />
            )}
            {isPending ? 'Signing in…' : 'Sign in'}
          </Button>

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Credentials are verified on the server with argon2id. Sessions last 24
            hours, then you will be asked to sign in again.
          </p>
        </form>
      </section>
    </div>
  )
}
