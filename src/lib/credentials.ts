import { verify } from '@node-rs/argon2'

/**
 * Server-only credential check. The username lives in `AUTH_USERNAME` and the
 * password exists only as an argon2id hash in `AUTH_PASSWORD_HASH`.
 *
 * This module must never be imported from a Client Component — it would drag
 * the native argon2 binding into the browser build.
 */

export function authUsername(): string {
  return (process.env.AUTH_USERNAME ?? '').trim()
}

/**
 * The argon2id hash is stored base64-encoded because Next.js performs `$VAR`
 * expansion inside `.env` files, which would mangle the `$argon2id$v=19$…`
 * PHC string. Raw PHC values are still accepted for convenience.
 */
function passwordHash(): string {
  const raw = (process.env.AUTH_PASSWORD_HASH ?? '').trim()
  if (!raw) return ''
  if (raw.startsWith('$argon2')) return raw
  try {
    return Buffer.from(raw, 'base64').toString('utf8').trim()
  } catch {
    return ''
  }
}

export function credentialsConfigured(): boolean {
  return Boolean(authUsername() && passwordHash())
}

/** Constant-time-ish username check followed by an argon2id verification. */
export async function verifyCredentials(
  username: string,
  password: string,
): Promise<boolean> {
  const expectedUser = authUsername()
  const hash = passwordHash()
  if (!expectedUser || !hash) return false

  const candidate = username.trim()
  if (candidate.length !== expectedUser.length) return false
  let diff = 0
  for (let i = 0; i < candidate.length; i += 1) {
    diff |= candidate.toLowerCase().charCodeAt(i) ^ expectedUser.toLowerCase().charCodeAt(i)
  }
  if (diff !== 0) return false

  try {
    return await verify(hash, password)
  } catch (error) {
    console.error('[credentials] argon2 verify failed:', error)
    return false
  }
}
