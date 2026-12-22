import type { NextAuthConfig } from 'next-auth'

/**
 * Edge-safe half of the Auth.js config.
 *
 * Contains everything the proxy can evaluate without Node-only APIs. The
 * Credentials provider (which needs argon2) is added in `auth.ts`.
 */
export default {
  session: {
    strategy: 'jwt',
    maxAge: Number(process.env.AUTH_SESSION_HOURS ?? 24) * 60 * 60,
  },
  pages: { signIn: '/login' },
  trustHost: true,
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id
        token.name = user.name ?? 'owner'
      }
      return token
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.id ?? '')
        session.user.name = String(token.name ?? 'owner')
      }
      return session
    },
  },
  providers: [],
} satisfies NextAuthConfig
