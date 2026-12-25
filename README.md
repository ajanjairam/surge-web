# Surge Web

Web client for the [Surge](https://github.com/SurgeDM/Surge) download manager:
queue downloads, watch the queue, check server health.

Built with **Next.js 16 (App Router)**, React 19, TanStack Query, Tailwind v4,
shadcn/ui and **Auth.js (NextAuth v5)** with argon2id credentials.

## Screenshots

<a href="screenshots/dashboard.png"><img src="screenshots/dashboard.png" alt="Dashboard: active transfers, speed, completed count and a 7-day outcome chart" width="100%"></a>

_Dashboard — live totals, and a 7-day / 30-day chart of successful, failed and
missing downloads._

| Downloads | Add a download |
| :--: | :--: |
| <a href="screenshots/downloads.png"><img src="screenshots/downloads.png" alt="Download queue with status filters, search and progress bars" width="100%"></a> | <a href="screenshots/add.png"><img src="screenshots/add.png" alt="New download form with URL, filename and folder fields" width="100%"></a> |
| Status filters, search, sorting, and pause / resume / cancel / delete per row | One URL to queue; filename, folder, mirrors and workers under **Advanced** |

| Service status | Sign in |
| :--: | :--: |
| <a href="screenshots/status.png"><img src="screenshots/status.png" alt="Service status page showing a healthy Surge server and connection details" width="100%"></a> | <a href="screenshots/login.png"><img src="screenshots/login.png" alt="Credential sign-in form" width="100%"></a> |
| Server health, latency, endpoint and token state | Username and password, verified server-side |

<p align="center">
  <a href="screenshots/dashboard-mobile.png"><img src="screenshots/dashboard-mobile.png" alt="Dashboard on a phone" width="280"></a><br>
  <sub>Mobile layout</sub>
</p>

## Why Next.js

The Surge API token and the Surge URL live **only** in server-side environment
variables. The browser talks to a Next.js route handler (`/api/surge/*`) that
attaches the bearer token. Nothing secret is inlined into the client bundle:

```bash
# .next/static contains none of: SURGE_TOKEN, SURGE_URL, AUTH_SECRET, AUTH_PASSWORD_HASH
```

You can verify it yourself with a grep over the build output after `pnpm build`.

## Getting started

```bash
pnpm install
cp .env.example .env.local     # then fill it in (see below)
pnpm hash-password "your-password" admin   # prints AUTH_USERNAME / AUTH_PASSWORD_HASH
pnpm dev                       # http://localhost:3000
```

Production:

```bash
pnpm build
pnpm start                     # Node server — this app can no longer be a static export
```

## Environment (`.env.local`, server-only)

| Variable | Purpose |
| :-- | :-- |
| `SURGE_URL` | Base URL of the Surge HTTP API, e.g. `http://127.0.0.1:11014` |
| `SURGE_TOKEN` | Bearer token for that API (`surge server --token …`, or Surge's `token` file) |
| `AUTH_USERNAME` | Login username |
| `AUTH_PASSWORD_HASH` | **base64** of the argon2id hash — see note below |
| `AUTH_SECRET` | Auth.js session encryption key (`openssl rand -base64 32`) |
| `AUTH_SESSION_HOURS` | Session lifetime, default `24` |
| `AUTH_TRUST_HOST` | `true` when running behind a proxy (Caddy, nginx, Vercel) |

`AUTH_PASSWORD_HASH` is base64 because Next.js expands `$VAR` inside `.env`
files and a raw `$argon2id$v=19$…` PHC string would be mangled. The server
decodes it (`src/lib/credentials.ts`) and accepts raw PHC strings too.

No `NEXT_PUBLIC_*` variable is used anywhere: those are the ones that would be
inlined into the browser bundle.

## Authentication

- Auth.js v5 with a **Credentials** provider; the password is verified against an
  argon2id hash on the server (`src/auth.ts`, `src/lib/credentials.ts`).
- Sessions are Auth.js **JWT** cookies: `HttpOnly`, `SameSite=Lax`, `Secure`
  over HTTPS, 24 h lifetime (`AUTH_SESSION_HOURS`).
- `src/proxy.ts` (Next 16's replacement for middleware) redirects every page
  request without a valid session to `/login?redirect=…`.
- `/api/surge/*` does not trust the proxy: the route handler calls `auth()` and
  answers `401` JSON without a session, so the API cannot be reached
  unauthenticated even if a page check were bypassed.
- Sign out uses `signOut()` and clears the cookie.

To rotate the password: `pnpm hash-password "new-password" admin`, replace
`AUTH_PASSWORD_HASH`, restart the server.

## Routes

| Path | What it does |
| :-- | :-- |
| `/` | Add a download (URL, filename, folder, mirrors, workers) |
| `/downloads` | Queue: status filters, name/URL search, sorting, pagination, pause / resume / cancel / delete |
| `/downloads/[id]` | Full detail for one download |
| `/status` | Health dashboard, connect / disconnect, server health tiles, server info |
| `/login` | Credential form |
| `/api/surge/[...path]` | Authenticated proxy to the Surge server (adds the bearer token) |
| `/api/auth/[...nextauth]` | Auth.js endpoints |

## Data fetching

TanStack Query v5 over axios (`src/lib/axios.ts`, base URL `/api/surge`):

| Query key | Data | Interval |
| :-- | :-- | :-- |
| `['surge', 'health']` | Server health | 30 s |
| `['surge', 'downloads']` | Download queue | 8 s |
| `['surge', 'download', id]` | A single download | 8 s |

Lifecycle actions run through `useDownloadAction()`, which invalidates the queue
and the detail query on settle. The navbar connect / disconnect switch pauses
polling via the queries' `enabled` flag.

## Theming

Light / dark / system from the navbar; `<html class="dark">` drives the shadcn
tokens in `src/app/globals.css`. The choice lives in `localStorage`
(`surge.theme`) and is applied by an inline script in `src/app/layout.tsx`
before first paint, so there is no flash.

## Deploying

Run it next to Surge so the API can stay on loopback:

```
Surge   127.0.0.1:11014
Next    pnpm start (127.0.0.1:3000)
Caddy   :443 → reverse_proxy 127.0.0.1:3000   # automatic HTTPS
```

Set `AUTH_TRUST_HOST=true` behind a proxy. Do not expose the Surge port itself.

## AI usage disclosure

This project is **fully vibe coded**: the code, refactors and documentation
were generated by AI coding assistants rather than written by hand. Treat it
as AI-generated software — read it before relying on it, especially in
production.

## Credits

This project is an unofficial web client for
[Surge](https://github.com/SurgeDM/Surge) by SurgeDM. Surge itself is a
separate project under its own license; this repository only talks to it.

## License

[MIT](LICENSE) © Ajan Jairam N

MIT is a permissive license and fits AI-generated code: it carries the standard
"AS IS" clause with no warranty of any kind and no liability for the author, so
anyone reusing it does so at their own risk.
