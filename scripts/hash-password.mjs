// Generates the login credential for .env.local.
//
//   node scripts/hash-password.mjs "your-password" [username]
//
// Prints AUTH_USERNAME / AUTH_PASSWORD_HASH lines. The password itself is never
// stored — only an argon2id hash, base64-encoded because Next.js expands `$VAR`
// inside .env files and a raw PHC string ($argon2id$v=19$...) would be mangled.
//
// Uses @noble/hashes (pure JavaScript argon2id), the same implementation the
// Worker verifies with at runtime, so no native addon or WASM is involved.
import { argon2id } from '@noble/hashes/argon2.js'

const [pwArg, userArg] = process.argv.slice(2)
if (!pwArg) {
  console.error('usage: node scripts/hash-password.mjs "your-password" [username]')
  process.exit(1)
}

const userName = userArg || 'admin'

// OWASP-ish argon2id parameters (memory 19 MiB, 2 iterations, 1 lane)
const PARAMS = { m: 19456, t: 2, p: 1, dkLen: 32 }
const salt = crypto.getRandomValues(new Uint8Array(16))

const encode = (bytes) => Buffer.from(bytes).toString('base64').replace(/=+$/, '')

const started = Date.now()
const digest = argon2id(pwArg, salt, PARAMS)
const elapsed = Date.now() - started

const phc = `$argon2id$v=19$m=${PARAMS.m},t=${PARAMS.t},p=${PARAMS.p}$${encode(salt)}$${encode(digest)}`
const encoded = Buffer.from(phc, 'utf8').toString('base64')

console.error(`(${elapsed} ms to derive the hash)`)
console.log('Paste these into .env.local (they are server-only):')
console.log('')
console.log(['AUTH_USERNAME=', userName].join(''))
console.log(['AUTH_PASSWORD_HASH=', encoded].join(''))
console.log('# Session lifetime in hours (default 24)')
console.log('AUTH_SESSION_HOURS=24')
