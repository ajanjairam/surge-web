'use client'

import {
  Activity,
  ChevronRight,
  Clock,
  Cpu,
  Hash,
  HeartPulse,
  Link2,
  Loader2,
  Power,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Tag,
  TriangleAlert,
} from 'lucide-react'
import type { ComponentType, ReactNode } from 'react'
import { useSession } from 'next-auth/react'
import type { SurgeInfo } from '@/app/api/surge/info/route'
import { ConnectionDot } from '@/components/connection-chip'
import { Button } from '@/components/ui/button'
import type { ConnectionState } from '@/context/health-context'
import { useHealthState } from '@/hooks/use-health-state'
import { useIsMounted } from '@/hooks/use-is-mounted'
import { useSurgeInfo } from '@/hooks/use-surge-info'
import { cn } from '@/lib/utils'

const TONE_STYLES: Record<ConnectionState, { text: string; ring: string }> = {
  connected: {
    text: 'text-emerald-600 dark:text-emerald-400',
    ring: 'bg-emerald-500/15',
  },
  unreachable: {
    text: 'text-destructive',
    ring: 'bg-destructive/15',
  },
  checking: {
    text: 'text-amber-600 dark:text-amber-400',
    ring: 'bg-amber-500/15',
  },
  disconnected: {
    text: 'text-muted-foreground',
    ring: 'bg-muted',
  },
}

const BADGE_LABEL: Record<ConnectionState, string> = {
  connected: 'Healthy',
  unreachable: 'Down',
  checking: 'Pending',
  disconnected: 'Paused',
}

const KEY_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  status: Activity,
  port: Hash,
  mode: Cpu,
  version: Tag,
  uptime: Clock,
  uptime_seconds: Clock,
  time: Clock,
}

function formatValue(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return value.map(formatValue).join(', ')
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Builds the single "Status / HTTP" value shown for the health response by
 * fusing the status the endpoint declares in its JSON body with the HTTP
 * status code, e.g. `ok (200)`.
 */
function combinedStatus(
  report:
    | { ok: boolean; httpStatus: number | null; body: unknown }
    | null
    | undefined,
): string {
  if (!report) return '—'

  const declared = isPlainObject(report.body)
    ? formatValue(report.body.status)
    : report.ok
      ? 'healthy'
      : 'down'
  const http = report.httpStatus != null ? String(report.httpStatus) : '—'

  return `${declared} (${http})`
}

function Tile({
  icon,
  label,
  value,
  mono = false,
}: {
  icon: ReactNode
  label: string
  value: ReactNode
  mono?: boolean
}) {
  return (
    <div className="bg-card p-4">
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {icon}
        {label}
      </div>
      <p
        className={cn(
          'mt-1 truncate text-sm font-semibold',
          mono && 'font-mono text-[13px]',
        )}
        title={typeof value === 'string' ? value : undefined}
      >
        {value}
      </p>
    </div>
  )
}

type TokenUi = {
  label: string
  description: string
  className: string
  icon: ReactNode
}

const TOKEN_STATE_UI: Record<string, TokenUi> = {
  accepted: {
    label: 'Working',
    description: 'Surge accepted the token. Downloads can be queued, paused and removed.',
    className: 'text-emerald-700 dark:text-emerald-300',
    icon: (
      <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
    ),
  },
  rejected: {
    label: 'Rejected',
    description:
      'Surge refused the token. Copy the current token into SURGE_TOKEN and restart the app.',
    className: 'text-destructive',
    icon: <ShieldAlert className="size-4 text-destructive" />,
  },
  missing: {
    label: 'Not set',
    description:
      'No token is configured yet, so downloads cannot be queued. Add SURGE_TOKEN and restart.',
    className: 'text-amber-600 dark:text-amber-400',
    icon: <ShieldAlert className="size-4 text-amber-500" />,
  },
  unreachable: {
    label: 'Server unreachable',
    description:
      'Could not reach Surge to test the token. Check that SURGE_URL is correct and Surge is running.',
    className: 'text-destructive',
    icon: <TriangleAlert className="size-4 text-destructive" />,
  },
}

function tokenStatusFor(info: SurgeInfo | null | undefined): TokenUi {
  if (!info) {
    return {
      label: 'Checking…',
      description: 'Asking Surge whether the stored token is accepted.',
      className: 'text-muted-foreground',
      icon: <Loader2 className="size-4 animate-spin" />,
    }
  }

  const ui = TOKEN_STATE_UI[info.tokenState] ?? TOKEN_STATE_UI.unreachable
  if (info.tokenState === 'accepted' && info.latencyMs != null) {
    return {
      ...ui,
      description: ui.description + ' Answered in ' + info.latencyMs + ' ms.',
    }
  }
  return ui
}

export default function StatusPage() {
  // `isChecking` is also true during the server render, so the busy variant of
  // the control waits for the client (see `useIsMounted`).
  const mounted = useIsMounted()
  const { report, isChecking, connection, isConnected, toggle, refresh } =
    useHealthState()
  const checking = mounted && isChecking
  const { data: session } = useSession()
  const userName = session?.user?.name ?? ''
  const { data: surgeInfo } = useSurgeInfo({ enabled: isConnected })

  const tokenStateMeta = tokenStatusFor(surgeInfo)
  const styles = TONE_STYLES[connection]

  const headline =
    connection === 'disconnected'
      ? 'Live checks paused'
      : connection === 'checking'
        ? 'Checking the service…'
        : report?.ok
          ? 'All systems operational'
          : 'Service unreachable'

  const subline =
    connection === 'disconnected'
      ? 'Disconnected from the server — connect to resume polling.'
      : (report?.error ??
        (report
          ? `Health check passed in ${report.latencyMs} ms`
          : 'Contacting /health…'))

  const rawBody = report?.body
  const body = isPlainObject(rawBody) ? Object.entries(rawBody) : []
  // `status` is folded into the combined Status tile below.
  const tiles = body.filter(([key]) => key !== 'status')

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Service status</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Live health of the Surge server, polled every 30 seconds.
        </p>
      </div>


      <section className="rounded-2xl border bg-card p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="mt-2">
              <ConnectionDot state={connection} />
            </span>
            <div>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                {headline}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{subline}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
                styles.ring,
                styles.text,
              )}
            >
              <Activity className="size-3.5" />
              {BADGE_LABEL[connection]}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={toggle}
              title={
                isConnected
                  ? 'Stop polling the server'
                  : 'Start polling the server'
              }
            >
              <Power className="size-3.5" />
              {isConnected ? 'Disconnect' : 'Connect'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refresh()}
              disabled={!isConnected || checking}
            >
              <RefreshCw
                className={cn('size-3.5', checking && 'animate-spin')}
              />
              {checking ? 'Checking' : 'Refresh'}
            </Button>
          </div>
        </div>

      </section>

      <section>
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <Link2 className="size-3.5" />
          Connection
        </h2>

        <div className="rounded-2xl border bg-card p-5 shadow-sm">
          <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <p className="text-xs text-muted-foreground">Endpoint</p>
            <p
              className="mt-0.5 font-mono text-[13px] break-all"
              title={surgeInfo?.endpoint}
            >
              {surgeInfo?.endpoint ?? 'looking up…'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              The address your server uses to reach Surge. Your browser never
              talks to it directly — every request is relayed by the app.
            </p>
          </div>

          <div>
            <p className="text-xs text-muted-foreground">API token</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium">
              {tokenStateMeta.icon}
              <span className={tokenStateMeta.className}>
                {tokenStateMeta.label}
              </span>
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {tokenStateMeta.description}
            </p>
          </div>
        </div>

        <p className="mt-4 flex items-center gap-1.5 border-t pt-3 text-xs text-muted-foreground">
          {userName ? (
            <>
              <ShieldCheck className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              Signed in as <span className="font-medium">{userName}</span> — your
              session lasts 24 hours.
            </>
          ) : (
            <>
              <ShieldAlert className="size-3.5 shrink-0 text-destructive" />
              Not signed in.
            </>
          )}
          </p>
        </div>
      </section>

      <section>
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <HeartPulse className="size-3.5" />
          Health response
        </h2>

        <div className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-3">
          <Tile
            icon={<Activity className="size-3.5" />}
            label="Status"
            value={combinedStatus(report)}
            mono
          />
          <Tile
            icon={<Activity className="size-3.5" />}
            label="Latency"
            value={report ? `${report.latencyMs} ms` : '—'}
            mono
          />
          <Tile
            icon={<Clock className="size-3.5" />}
            label="Last checked"
            value={report ? new Date(report.checkedAt).toLocaleTimeString() : '—'}
            mono
          />
          {tiles.map(([key, value]) => {
            const Icon = KEY_ICONS[key] ?? ChevronRight
            return (
              <Tile
                key={key}
                icon={<Icon className="size-3.5" />}
                label={key}
                value={formatValue(value)}
                mono
              />
            )
          })}
        </div>

        {body.length === 0 && (
          <p className="mt-3 flex items-center gap-2 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
            {connection === 'disconnected' ? (
              <>
                <Power className="size-4 shrink-0" />
                Disconnected — nothing to show until you connect again.
              </>
            ) : isChecking ? (
              <>
                <Loader2 className="size-4 shrink-0 animate-spin" />
                Waiting for the first response…
              </>
            ) : (
              <>
                <TriangleAlert className="size-4 shrink-0" />
                Surge answered, but without a JSON body.
              </>
            )}
          </p>
        )}
      </section>
    </>
  )
}
