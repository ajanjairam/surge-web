import { NextResponse } from 'next/server'
import { auth } from '@/auth'

/**
 * Non-secret connection info for the status page (`/api/surge/info`).
 * Requires a session and never returns the token itself — only whether Surge
 * accepted it. Defined as a static segment so it wins over the `[...path]`
 * proxy catch-all.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type TokenState = 'accepted' | 'rejected' | 'missing' | 'unreachable'

export type SurgeInfo = {
  endpoint: string
  tokenConfigured: boolean
  tokenState: TokenState
  latencyMs: number | null
}

async function probe(endpoint: string, token: string): Promise<{ state: TokenState; latencyMs: number | null }> {
  const started = performance.now()
  try {
    // `/capabilities` is authenticated, unlike `/health`, so a 200 here really
    // means the token works.
    const res = await fetch(`${endpoint}/capabilities`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    const latencyMs = Math.round(performance.now() - started)
    if (res.status === 401 || res.status === 403) return { state: 'rejected', latencyMs }
    if (!res.ok) return { state: 'unreachable', latencyMs }
    return { state: 'accepted', latencyMs }
  } catch {
    return { state: 'unreachable', latencyMs: null }
  }
}

export async function GET() {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const endpoint = (process.env.SURGE_URL ?? '').trim().replace(/\/+$/, '')
  const token = (process.env.SURGE_TOKEN ?? '').trim()
  const tokenConfigured = token.length > 0

  if (!endpoint || !tokenConfigured) {
    return NextResponse.json<SurgeInfo>({
      endpoint: endpoint || 'not configured',
      tokenConfigured,
      tokenState: 'missing',
      latencyMs: null,
    })
  }

  const { state, latencyMs } = await probe(endpoint, token)
  return NextResponse.json<SurgeInfo>({
    endpoint,
    tokenConfigured,
    tokenState: state,
    latencyMs,
  })
}
