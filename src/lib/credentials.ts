import { argon2id } from '@noble/hashes/argon2.js'

/**
 * Server-only credential check. The username lives in `AUTH_USERNAME` and the
 * password exists only as an argon2id hash in `AUTH_PASSWORD_HASH`.
 *
 * Verification uses `@noble/hashes` argon2id: pure JavaScript, no native addon
 * and no WebAssembly. That matters because Cloudflare Workers reject
 * `WebAssembly.compile()` at runtime ("Wasm code generation disallowed by
 * embedder"), so WASM-based argon2 (hash-wasm, argon2-browser) cannot be used
 * there. This module must never be imported from a Client Component — it would
 * drag argon2 into the browser bundle.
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
    // atob is global in Node 18+ and in Workers; Buffer is not always available.
    return atob(raw).trim()
  } catch {
    return ''
  }
}

type PhcHash = {
  algorithm: 'argon2id' | 'argon2i' | 'argon2d'
  version: number
  m: number
  t: number
  p: number
  salt: Uint8Array
  digest: Uint8Array
}

const PHC_PATTERN =
  /^\$(argon2id|argon2i|argon2d)\$v=(\d+)\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/

function decodeBase64(value: string): Uint8Array {
  // PHC strings use unpadded standard base64; atob accepts both forms.
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function parsePhc(hash: string): PhcHash | null {
  const match = PHC_PATTERN.exec(hash)
  if (!match) return null
  const [, algorithm, version, m, t, p, salt, digest] = match
  try {
    return {
      algorithm: algorithm as PhcHash['algorithm'],
      version: Number(version),
      m: Number(m),
      t: Number(t),
      p: Number(p),
      salt: decodeBase64(salt),
      digest: decodeBase64(digest),
    }
  } catch {
    return null
  }
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i]
  return diff === 0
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
  const stored = passwordHash()
  if (!expectedUser || !stored) return false
  if (password.length > 1024) return false

  const candidate = username.trim()
  if (candidate.length !== expectedUser.length) return false
  let diff = 0
  for (let i = 0; i < candidate.length; i += 1) {
    diff |= candidate.toLowerCase().charCodeAt(i) ^ expectedUser.toLowerCase().charCodeAt(i)
  }
  if (diff !== 0) return false

  const parsed = parsePhc(stored)
  // Only argon2id is accepted: it is the variant the hash-password script emits.
  if (!parsed || parsed.algorithm !== 'argon2id') return false
  if (parsed.version !== 0x13 && parsed.version !== 0x10) return false
  if (parsed.digest.length < 16) return false

  try {
    const derived = argon2id(password, parsed.salt, {
      t: parsed.t,
      m: parsed.m,
      p: parsed.p,
      dkLen: parsed.digest.length,
      version: parsed.version === 0x10 ? 0x10 : 0x13,
    })
    return equalBytes(derived, parsed.digest)
  } catch (error) {
    console.error('[credentials] argon2 verify failed:', error)
    return false
  }
}
