const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const

/** 1536 → "1.5 KB" */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024
    unit += 1
  }
  const decimals = value < 10 && unit > 0 ? 1 : 0
  return `${value.toFixed(decimals)} ${UNITS[unit]}`
}

/** 1536 → "1.5 KB/s" */
export function formatSpeed(bytesPerSecond: number): string {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return '—'
  return `${formatBytes(bytesPerSecond)}/s`
}

/**
 * Compact axis tick: `0` → "0", `1536` → "1.5K", `12_000_000` → "12M".
 *
 * `formatSpeed()` returns an em dash for zero, which is correct beside a label
 * but wrong on a Y axis, so the chart uses this instead.
 */
const AXIS_UNITS: Record<string, string> = {
  B: 'B',
  KB: 'K',
  MB: 'M',
  GB: 'G',
  TB: 'T',
}

export function formatSpeedAxis(bytesPerSecond: number): string {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return '0'
  const [value, unit] = formatBytes(bytesPerSecond).split(' ')
  return `${value}${AXIS_UNITS[unit ?? 'B'] ?? unit}`
}

/** 95 → "1m 35s" */
export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—'
  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) return `${hours}h ${minutes}m`
  if (minutes > 0) return `${minutes}m ${secs}s`
  return `${secs}s`
}

/**
 * Surge's `time_taken` → human duration.
 *
 * The unit is **milliseconds**, not seconds: Surge computes
 * `TotalSize * 1000 / TimeTaken` to recover bytes per second
 * (`internal/service/local_service.go`, `completedSpeedBps`). Feeding those
 * numbers to `formatEta` turned a 47 s download into "13h 4m".
 */
export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—'
  if (ms < 1000) return `${Math.round(ms)} ms`

  const total = Math.round(ms / 1000)
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60

  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${minutes}m`
  if (minutes > 0) return `${minutes}m ${seconds}s`
  return `${seconds}s`
}

/** 42.7 → "42.7%" (surge reports 0–100) */
export function formatPercent(progress: number): string {
  if (!Number.isFinite(progress)) return '0%'
  const clamped = Math.min(100, Math.max(0, progress))
  return `${clamped.toFixed(clamped < 10 ? 1 : 0)}%`
}

/** Unix seconds → compact local date/time ("22 Dec, 08:22"); 0/undefined → "—" */
export function formatShortDateTime(unixSeconds?: number): string {
  if (!unixSeconds || unixSeconds <= 0) return '—'
  const ms = unixSeconds < 1e12 ? unixSeconds * 1000 : unixSeconds
  return new Date(ms).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** Unix seconds → local date/time; 0/undefined → "—" */
export function formatDateTime(unixSeconds?: number): string {
  if (!unixSeconds || unixSeconds <= 0) return '—'
  const ms = unixSeconds < 1e12 ? unixSeconds * 1000 : unixSeconds
  return new Date(ms).toLocaleString()
}
