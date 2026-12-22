import type { Metadata } from 'next'
import { AppNav } from '@/components/app-nav'
import { Providers } from './providers'
import './globals.css'

export const metadata: Metadata = {
  title: 'Surge — Web client',
  description: 'Queue and monitor Surge downloads',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Apply the stored theme before first paint (no flash). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(() => {
              try {
                const stored = localStorage.getItem('surge.theme') || 'system'
                const dark = stored === 'dark' || (stored === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
                document.documentElement.classList.toggle('dark', dark)
                document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
              } catch {}
            })()`,
          }}
        />
      </head>
      <body className="min-h-svh">
        <Providers>
          <div className="flex min-h-svh flex-col">
            <AppNav />
            {/*
              * `[&>*]:min-w-0` is load-bearing: `main` is a column flex container,
              * and its children get an implicit `min-width: auto` that resolves to
              * their min-content width. A single unbreakable string (a filename or
              * server path in the download detail card) then stretched the page to
              * ~1200 px and made mobile browsers zoom out instead of truncating.
              */}
            <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-6 [&>*]:min-w-0 sm:px-6 sm:py-10">
              {children}
            </main>
          </div>
        </Providers>
      </body>
    </html>
  )
}
