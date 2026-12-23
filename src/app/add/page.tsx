'use client'

import {
  CheckCircle2,
  ChevronDown,
  Download,
  Settings2,
  TriangleAlert,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  enqueueDownload,
  SURGE_ENDPOINTS,
  type DownloadRequest,
  type QueuedDownload,
} from '@/lib/surge-api'

type SubmitState =
  | { status: 'idle' }
  | { status: 'submitting' }
  | { status: 'queued'; result: QueuedDownload }
  | { status: 'error'; message: string }

const EMPTY_FORM = {
  url: '',
  filename: '',
  path: '',
  mirrors: '',
  workers: '',
}

export default function AddPage() {
  const router = useRouter()
  const [form, setForm] = useState(EMPTY_FORM)
  const [state, setState] = useState<SubmitState>({ status: 'idle' })
  const [urlError, setUrlError] = useState<string | null>(null)

  const isSubmitting = state.status === 'submitting'

  function update<K extends keyof typeof EMPTY_FORM>(
    key: K,
    value: (typeof EMPTY_FORM)[K],
  ) {
    setForm((previous) => ({ ...previous, [key]: value }))
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const url = form.url.trim()
    if (!/^https?:\/\/\S+$/i.test(url)) {
      setUrlError('Enter a full http:// or https:// URL')
      return
    }
    setUrlError(null)

    setState({ status: 'submitting' })

    const request: DownloadRequest = { url }
    if (form.filename.trim()) request.filename = form.filename.trim()
    if (form.path.trim()) request.path = form.path.trim()

    const mirrors = form.mirrors
      .split(/[\s,]+/)
      .map((mirror) => mirror.trim())
      .filter(Boolean)
    if (mirrors.length > 0) request.mirrors = mirrors

    const workers = Number.parseInt(form.workers, 10)
    if (Number.isFinite(workers) && workers > 0) request.workers = workers

    try {
      const result = await enqueueDownload(request)
      setState({ status: 'queued', result })
      setForm((previous) => ({ ...EMPTY_FORM, path: previous.path }))
      // Straight to the new download so its progress is visible immediately.
      // `POST /download` returns the id; without one (older Surge, odd reply)
      // the success card below stays put instead of navigating nowhere.
      if (result.id) router.push(`/downloads/${result.id}`)
    } catch (error) {
      setState({
        status: 'error',
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">New download</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Queue a URL on your Surge server. It downloads in the background —
          watch progress in the TUI or{' '}
          <code className="font-mono text-[13px]">surge ls</code>.
        </p>
      </div>


      <div>
        <section className="rounded-2xl border bg-card p-6 shadow-sm">
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <Label htmlFor="url">
                File URL <span className="text-destructive">*</span>
              </Label>
              <Input
                id="url"
                name="url"
                type="url"
                inputMode="url"
                autoComplete="off"
                placeholder="https://example.com/archive.tar.gz"
                value={form.url}
                onChange={(event) => update('url', event.target.value)}
                aria-invalid={urlError ? true : undefined}
                aria-describedby={urlError ? 'url-error' : undefined}
                className="font-mono"
                required
              />
              {urlError && (
                <p id="url-error" className="text-xs text-destructive">
                  {urlError}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="filename">Filename</Label>
                <Input
                  id="filename"
                  name="filename"
                  placeholder="auto-detected"
                  value={form.filename}
                  onChange={(event) => update('filename', event.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="path">Save to folder</Label>
                <Input
                  id="path"
                  name="path"
                  placeholder="server default"
                  value={form.path}
                  onChange={(event) => update('path', event.target.value)}
                  className="font-mono"
                />
              </div>
            </div>

            <details className="group rounded-xl border bg-muted/30 px-4">
              <summary className="flex cursor-pointer list-none items-center gap-2 py-2.5 text-sm font-medium">
                <Settings2 className="size-3.5" />
                Advanced
                <ChevronDown className="ml-auto size-3.5 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <div className="grid gap-4 pt-1 pb-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="mirrors">Mirrors</Label>
                  <Input
                    id="mirrors"
                    name="mirrors"
                    placeholder="comma separated URLs"
                    value={form.mirrors}
                    onChange={(event) => update('mirrors', event.target.value)}
                    className="font-mono"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="workers">Workers</Label>
                  <Input
                    id="workers"
                    name="workers"
                    type="number"
                    min={1}
                    max={64}
                    placeholder="auto"
                    value={form.workers}
                    onChange={(event) => update('workers', event.target.value)}
                    className="font-mono"
                  />
                </div>
              </div>
            </details>

            <div className="flex items-center gap-3">
              <Button type="submit" disabled={isSubmitting}>
                <Download className="size-4" />
                {isSubmitting ? 'Queueing…' : 'Download'}
              </Button>
              <span className="font-mono text-xs text-muted-foreground">
                POST {SURGE_ENDPOINTS.download}
              </span>
            </div>

            {state.status === 'queued' && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="min-w-0">
                  <p className="font-medium text-emerald-700 dark:text-emerald-300">
                    {state.result.message ??
                      'Download queued successfully'}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
                    {state.result.filename ?? 'pending filename'}
                    {state.result.id ? ` · ${state.result.id}` : ''}
                  </p>
                </div>
              </div>
            )}

            {state.status === 'error' && (
              <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
                <div>
                  <p className="font-medium text-destructive">
                    Could not queue the download
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {state.message}
                  </p>
                </div>
              </div>
            )}
          </form>
        </section>
      </div>
    </>
  )
}
