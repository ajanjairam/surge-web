import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import authConfig from '@/auth.config'
import { verifyCredentials } from '@/lib/credentials'

/**
 * Full Auth.js instance (Node runtime): adds the Credentials provider, which
 * verifies the password against the argon2id hash in `AUTH_PASSWORD_HASH`.
 *
 * Secrets used here never reach the browser:
 *   AUTH_SECRET, AUTH_USERNAME, AUTH_PASSWORD_HASH
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        username: { label: 'Username', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      authorize: async (credentials) => {
        const input = credentials as Record<string, unknown> | undefined
        const username = typeof input?.username === 'string' ? input.username : ''
        const rawPassword = input ? input['password'] : undefined
        const password = typeof rawPassword === 'string' ? rawPassword : ''
        if (!username || !password) return null
        if (!(await verifyCredentials(username, password))) return null
        return { id: 'owner', name: username }
      },
    }),
  ],
})
