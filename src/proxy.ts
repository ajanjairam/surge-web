import { getToken } from 'next-auth/jwt'
import { NextResponse, type NextRequest } from 'next/server'

/**
 * Next 16 proxy (formerly `middleware`): server-enforced route protection.
 * Reads the Auth.js session cookie, so unauthenticated visitors never even get
 * the app shell — a real check, unlike the old client-side gate.
 */
export default async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl

  // Never interfere with API routes (they answer with JSON), Next internals or
  // static assets. Filtering here explicitly avoids depending on matcher
  // semantics.
  if (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/_next/') ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next()
  }

  const isLogin = pathname === '/login'

  const token = await getToken({
    req: request,
    secret: process.env.AUTH_SECRET,
    secureCookie: request.nextUrl.protocol === 'https:',
  })

  if (!token && !isLogin) {
    const url = new URL('/login', request.url)
    url.searchParams.set('redirect', pathname + search)
    return NextResponse.redirect(url)
  }

  if (token && isLogin) {
    return NextResponse.redirect(new URL('/', request.url))
  }

  return NextResponse.next()
}

export const config = {
  // Broad matcher; the allow-list inside `proxy` keeps API and static routes
  // untouched.
  matcher: ['/((?!_next/static|_next/image).*)'],
}
