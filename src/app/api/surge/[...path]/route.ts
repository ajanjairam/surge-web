import { NextResponse, type NextRequest } from 'next/server'
import { auth } from '@/auth'

/**
 * Authenticated proxy to the Surge HTTP API.
 *
 * The browser only ever talks to this route: `SURGE_URL` and `SURGE_TOKEN`
 * stay in server-side env, and the request is rejected unless there is a valid
 * Auth.js session. Nothing secret reaches the client bundle.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const HOP_HEADERS = new Set([
  'host',
  'connection',
  'content-length',
  'authorization',
  'cookie',
  'accept-encoding',
])

function upstreamBase(): string | null {
  const url = (process.env.SURGE_URL ?? '').trim()
  return url ? url.replace(/\/+$/, '') : null
}

async function proxy(request: NextRequest, path: string[]) {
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

  const target = `${base}/${path.join('/')}${request.nextUrl.search}`
  const headers = new Headers()
  request.headers.forEach((value, key) => {
    if (!HOP_HEADERS.has(key.toLowerCase())) headers.set(key, value)
  })
  headers.set('authorization', `Bearer ${token}`)
  headers.set('accept', 'application/json')

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD'

  try {
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? await request.text() : undefined,
      cache: 'no-store',
      redirect: 'manual',
    })

    const body = await upstream.text()
    return new NextResponse(body, {
      status: upstream.status,
      headers: {
        'content-type':
          upstream.headers.get('content-type') ?? 'application/json',
        'cache-control': 'no-store',
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Upstream unreachable'
    return NextResponse.json({ error: `Surge unreachable: ${message}` }, { status: 502 })
  }
}

type RouteContext = { params: Promise<{ path: string[] }> }

export async function GET(request: NextRequest, ctx: RouteContext) {
  const { path } = await ctx.params
  return proxy(request, path)
}

export async function POST(request: NextRequest, ctx: RouteContext) {
  const { path } = await ctx.params
  return proxy(request, path)
}

export async function DELETE(request: NextRequest, ctx: RouteContext) {
  const { path } = await ctx.params
  return proxy(request, path)
}

export async function PUT(request: NextRequest, ctx: RouteContext) {
  const { path } = await ctx.params
  return proxy(request, path)
}

export async function PATCH(request: NextRequest, ctx: RouteContext) {
  const { path } = await ctx.params
  return proxy(request, path)
}
