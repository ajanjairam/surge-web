import { createContext } from 'react'

export type Theme = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export type ThemeContextValue = {
  /** What the user picked. */
  theme: Theme
  /** What is actually rendered (`system` resolved through the media query). */
  resolvedTheme: ResolvedTheme
  setTheme: (theme: Theme) => void
  /** light → dark → system → light */
  cycleTheme: () => void
}

export const THEME_STORAGE_KEY = 'surge.theme'

export const ThemeContext = createContext<ThemeContextValue | null>(null)
