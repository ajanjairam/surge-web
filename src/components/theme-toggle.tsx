import { Monitor, Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/hooks/use-theme'

const NEXT_LABEL = {
  light: 'Switch to dark mode',
  dark: 'Switch to system theme',
  system: 'Switch to light mode',
} as const

/** Cycles light → dark → system and reflects the current choice. */
export function ThemeToggle() {
  const { theme, resolvedTheme, cycleTheme } = useTheme()

  const Icon = theme === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun

  return (
    <Button
      variant="outline"
      size="icon-sm"
      onClick={cycleTheme}
      title={`Theme: ${theme} — ${NEXT_LABEL[theme]}`}
      aria-label={`Theme: ${theme}. ${NEXT_LABEL[theme]}`}
      className="cursor-pointer"
    >
      <Icon className="size-3.5" />
    </Button>
  )
}
