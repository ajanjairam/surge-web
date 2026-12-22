'use server'

import { AuthError } from 'next-auth'
import { signIn } from '@/auth'

export type LoginState = { error?: string }

function field(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === 'string' ? value : ''
}

/**
 * Server action for the login form. Credentials are verified inside
 * `authorize()` with argon2id; on success Auth.js sets the httpOnly session
 * cookie and throws a redirect, which must not be swallowed here.
 */
export async function loginAction(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const username = field(formData, 'username')
  const secret = field(formData, 'password')
  const rawRedirect = field(formData, 'redirect')
  const redirectTo = rawRedirect.startsWith('/') ? rawRedirect : '/'

  try {
    await signIn('credentials', { username, password: secret, redirectTo })
    return {}
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: 'Invalid username or password' }
    }
    throw error
  }
}
