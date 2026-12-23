import { NextResponse, type NextRequest } from 'next/server'
import { auth } from '@/auth'

/**
 * Streaming proxy for Surge's Server-Sent Events endpoint (`GET /events`).
 *
 * The generic `/api/surge/[...path]` proxy ends in `await upstream.text()`, so
 * pointing it at `/events` would buffer forever and deliver nothing. This route
 * pipes the upstream body through untouched instead.
 *
 * Same contract as the JSON proxy: an Auth.js session is required and the
 * bearer token is injected server-side, so `SURGE_TOKEN` never reaches the
 * browser. The browser opens `EventSource('/api/surge/events')` — it cannot set
 * headers itself, but same-origin cookies are sent, and `src/proxy.ts` already
 * skips `/api/*`.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function upstreamBase(): string | null {
  const url = (process.env.SURGE_URL ?? '').trim()
  return url ? url.replace(/\/+$/, '') : null
}

export async function GET(request: NextRequest) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const base = upstreamBase()
  const token = (process.env.SURGE_TOKEN ?? '').trim()
  if (!base || !token) {
    return NextResponse.json(
      { error: 'Surge is not configured on the server' },
      { status: 500 },
    )
  }

  try {
    const upstream = await fetch(`${base}/events`, {
      headers: {
        accept: 'text/event-stream',
        'cache-control': 'no-cache',
        authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
      // Abort the upstream subscription as soon as the browser goes away,
      // otherwise Surge keeps a dead subscriber per closed tab.
      signal: request.signal,
    })

    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { error: `Surge /events responded ${upstream.status}` },
        { status: 502 },
      )
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        // `no-transform` stops proxies from re-chunking the stream, and
        // `x-accel-buffering: no` does the same for nginx/Caddy in front of us.
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      },
    })
  } catch (error) {
    if (request.signal.aborted) {
      // Browser closed the tab: not an error worth reporting.
      return new Response(null, { status: 499 })
    }
    const message = error instanceof Error ? error.message : 'Upstream unreachable'
    return NextResponse.json(
      { error: `Surge unreachable: ${message}` },
      { status: 502 },
    )
  }
}
