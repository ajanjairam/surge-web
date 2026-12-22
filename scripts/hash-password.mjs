// Generates the login credential for .env.local.
//
//   node scripts/hash-password.mjs "your-password" [username]
//
// Prints AUTH_USERNAME / AUTH_PASSWORD_HASH lines. The password itself is never
// stored — only an argon2id hash, base64-encoded because Next.js expands `$VAR`
// inside .env files and a raw PHC string ($argon2id$v=19$...) would be mangled.
import { hash } from '@node-rs/argon2'

const password = process.argv[2]
if (!password) {
  console.error('usage: node scripts/hash-password.mjs "your-password" [username]')
  process.exit(1)
}

const username = process.argv[3] || 'admin'
const phc = await hash(password, {
  // OWASP-ish argon2id parameters (memory 19 MiB, 2 iterations, 1 lane)
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
})

const encoded = Buffer.from(phc, 'utf8').toString('base64')

console.log('Paste these into .env.local (they are server-only):')
console.log('')
console.log('AUTH_USERNAME=' + username)
console.log('AUTH_PASSWORD_HASH=' + encoded)
console.log('')
console.log('# Session lifetime in hours (default 24)')
console.log('AUTH_SESSION_HOURS=24')
