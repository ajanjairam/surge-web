'use client'

import { LogOut, Zap } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { signOut, useSession } from 'next-auth/react'
import { ConnectionChip } from '@/components/connection-chip'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', title: 'Overview of the queue and history' },
  { href: '/add', label: 'Add', title: 'Queue a new download' },
  { href: '/downloads', label: 'Downloads', title: 'All downloads' },
] as const

/** Shared navbar. Hidden on the login page. */
export function AppNav() {
  const pathname = usePathname()
  const { data: session } = useSession()

  if (pathname === '/login') return null

  return (
    <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
      {/*
       * Two rows on phones (brand + links, then the connection controls) and one
       * row from `sm` up, so nothing is clipped or needs horizontal scrolling at
       * 360 px.
       */}
      <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center gap-x-2 gap-y-2 px-4 py-2.5 sm:gap-x-4 sm:px-6 sm:py-3">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-foreground text-background">
            <Zap className="size-4" />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block text-sm font-semibold">Surge</span>
            <span className="hidden text-xs text-muted-foreground sm:block">
              Web client
            </span>
          </span>
        </Link>

        <nav className="order-3 -mx-1 flex w-full items-center gap-1 overflow-x-auto px-1 sm:order-none sm:mx-0 sm:ml-auto sm:w-auto sm:gap-2 sm:overflow-visible sm:px-0">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.title}
                className={cn(
                  'shrink-0 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors sm:px-3 sm:text-sm',
                  active
                    ? 'bg-muted text-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1.5 sm:ml-0 sm:gap-2">
          <ConnectionChip />
          <ThemeToggle />
          {session?.user && (
            <Button
              variant="outline"
              size="icon-sm"
              title={`Sign out ${session.user.name ?? ''}`.trim()}
              aria-label="Sign out"
              onClick={() => void signOut({ redirectTo: '/login' })}
              className="cursor-pointer"
            >
              <LogOut className="size-3.5" />
            </Button>
          )}
        </div>
      </div>
    </header>
  )
}
