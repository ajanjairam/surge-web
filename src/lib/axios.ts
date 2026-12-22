import axios from 'axios'

/**
 * The browser talks to the Next.js route handler at `/api/surge`, which adds
 * the `Authorization: Bearer …` header server-side. Neither `SURGE_URL` nor
 * `SURGE_TOKEN` is present anywhere in the client bundle.
 */
export const SURGE_API_BASE = '/api/surge'

export const api = axios.create({
  baseURL: SURGE_API_BASE,
  timeout: 15_000,
  headers: { Accept: 'application/json' },
})
