import {
  useCallback,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import {
  THEME_STORAGE_KEY,
  ThemeContext,
  type ResolvedTheme,
  type Theme,
  type ThemeContextValue,
} from '@/context/theme-context'

const DARK_QUERY = '(prefers-color-scheme: dark)'

function readStoredTheme(): Theme {
  if (typeof window === 'undefined') return 'system'
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (stored === 'light' || stored === 'dark' || stored === 'system') {
      return stored
    }
  } catch {
    // localStorage can be unavailable — fall through to the system default.
  }
  return 'system'
}

/*
 * The stored theme and the OS colour scheme are both browser-only state that
 * does not exist during the server render, so they are read through
 * `useSyncExternalStore`: it renders the server snapshot first, then the real
 * value after hydration. Reading localStorage or matchMedia during the first
 * client render instead makes the client markup differ from the server's — a
 * hydration mismatch, which is what `ThemeToggle` triggered with a different
 * icon and a different `title` / `aria-label` for a stored non-system theme.
 */

const themeListeners = new Set<() => void>()

function notifyThemeListeners(): void {
  for (const listener of themeListeners) listener()
}

function themeSnapshot(): Theme {
  return readStoredTheme()
}

function themeServerSnapshot(): Theme {
  return 'system'
}

function subscribeTheme(onChange: () => void): () => void {
  themeListeners.add(onChange)
  // A theme change in another tab arrives as a `storage` event.
  window.addEventListener('storage', onChange)
  return () => {
    themeListeners.delete(onChange)
    window.removeEventListener('storage', onChange)
  }
}

function darkQuerySnapshot(): boolean {
  return window.matchMedia(DARK_QUERY).matches
}

function darkQueryServerSnapshot(): boolean {
  return false
}

function subscribeDarkQuery(onChange: () => void): () => void {
  const query = window.matchMedia(DARK_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Applies light/dark/system to `<html class="dark">` and remembers the choice. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(
    subscribeTheme,
    themeSnapshot,
    themeServerSnapshot,
  )
  const systemDark = useSyncExternalStore(
    subscribeDarkQuery,
    darkQuerySnapshot,
    darkQueryServerSnapshot,
  )

  const resolvedTheme: ResolvedTheme =
    theme === 'system' ? (systemDark ? 'dark' : 'light') : theme

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', resolvedTheme === 'dark')
    root.style.colorScheme = resolvedTheme
    // Keep mobile browser chrome in sync with the rendered theme.
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', resolvedTheme === 'dark' ? '#0b0b0c' : '#ffffff')
  }, [resolvedTheme])

  // Written only on an explicit choice — never on mount, which used to rewrite
  // the stored value with the pre-hydration default.
  const setTheme = useCallback((next: Theme) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // Ignore storage failures (private mode) — the UI still switches.
    }
    notifyThemeListeners()
  }, [])

  const cycleTheme = useCallback(() => {
    setTheme(theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light')
  }, [theme, setTheme])

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, resolvedTheme, setTheme, cycleTheme }),
    [theme, resolvedTheme, setTheme, cycleTheme],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
