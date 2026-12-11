import { ArrowRight, Check, CircleAlert, LayoutGrid, Minus, Pencil, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { LoadingStatus } from '../../components/LoadingStatus'
import { Button } from '../../components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../components/ui/dialog'
import { cn } from '../../lib/utils'
import { pageChanges } from './pageChanges'
import { readPublished, type Page, type Widget } from './data'

type Props = {
  open: boolean
  page: Page
  publishedAt: string
  checking: boolean
  statusError: boolean
  snapshot?: Page['published_snapshot']
  onClose: () => void
  restoreFocus: () => void
}

const changeStyles = {
  Added: { icon: Plus, color: 'bg-emerald-50 text-emerald-700' },
  Updated: { icon: Pencil, color: 'bg-amber-50 text-amber-800' },
  Removed: { icon: Minus, color: 'bg-rose-50 text-rose-700' },
}

function ChangedWidgets({ label, widgets }: { label: keyof typeof changeStyles; widgets: Widget[] }) {
  if (!widgets.length) return null
  const { icon: Icon, color } = changeStyles[label]

  return (
    <section className="px-4 py-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <span className={cn('grid size-6 place-items-center rounded-md', color)}>
          <Icon size={14} aria-hidden="true" />
        </span>
        {label} widgets
        <span className="ml-auto text-xs font-medium text-slate-500 tabular-nums">
          {widgets.length}
        </span>
      </h3>
      <ul className="mt-1 ml-8 divide-y divide-slate-100 text-sm text-slate-600">
        {widgets.map((widget) => (
          <li key={widget.id} className="break-words py-2">
            {widget.title.trim() || 'Untitled widget'}
          </li>
        ))}
      </ul>
    </section>
  )
}

function ChangesList({
  page,
  baseline,
  publicSnapshot,
}: {
  page: Page
  baseline: Page['published_snapshot'] | Page | undefined
  publicSnapshot: boolean
}) {
  const changes = pageChanges(page, baseline ?? undefined, publicSnapshot)
  const hasWidgetChanges = changes.added.length + changes.updated.length + changes.removed.length > 0
  const draftOnlyCount = page.content.widgets.filter((widget) => widget.draftOnly).length

  return (
    <>
      {publicSnapshot && (
        <p className="text-xs text-slate-500">
          This comparison uses the published layout. Chart data and source settings are excluded.
        </p>
      )}
      {changes.oldTitle !== undefined && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h3 className="mb-3 text-sm font-semibold text-slate-800">Page title changed</h3>
          <div className="grid items-start gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            <div className="rounded-md bg-slate-50 px-3 py-2">
              <p className="text-xs font-medium text-slate-500">Published</p>
              <p className="mt-1 break-words text-sm text-slate-700">{changes.oldTitle}</p>
            </div>
            <ArrowRight
              size={16}
              className="hidden self-center text-slate-400 sm:block"
              aria-hidden="true"
            />
            <div className="rounded-md bg-indigo-50 px-3 py-2">
              <p className="text-xs font-medium text-indigo-700">Current draft</p>
              <p className="mt-1 break-words text-sm font-medium text-indigo-950">{page.title}</p>
            </div>
          </div>
        </section>
      )}
      {hasWidgetChanges && (
        <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          <ChangedWidgets label="Added" widgets={changes.added} />
          <ChangedWidgets label="Updated" widgets={changes.updated} />
          <ChangedWidgets label="Removed" widgets={changes.removed} />
        </div>
      )}
      {!hasWidgetChanges && changes.oldTitle === undefined && (
        <div className="flex flex-col items-center rounded-lg border border-slate-200 bg-white px-4 py-8 text-center">
          <span className="mb-3 grid size-10 place-items-center rounded-full bg-indigo-50 text-indigo-700">
            {baseline ? (
              <Check size={20} aria-hidden="true" />
            ) : (
              <LayoutGrid size={20} aria-hidden="true" />
            )}
          </span>
          <h3 className="text-sm font-semibold text-slate-800">
            {baseline
              ? 'No changes to publish'
              : draftOnlyCount
                ? 'No widgets are set to publish'
                : 'This page has no widgets yet'}
          </h3>
        </div>
      )}
      {draftOnlyCount > 0 && (
        <p className="text-xs text-slate-500">
          {draftOnlyCount === 1
            ? '1 draft-only widget will stay in Studio.'
            : `${draftOnlyCount} draft-only widgets will stay in Studio.`}
        </p>
      )}
    </>
  )
}

export function PublishChangesDialog({
  open,
  page,
  publishedAt,
  checking,
  statusError,
  snapshot,
  onClose,
  restoreFocus,
}: Props) {
  const [publicResult, setPublicResult] = useState<{ publishedAt: string; page: Page | null }>()
  const usePublicPage = Boolean(publishedAt) && !snapshot
  const publicPage = publicResult?.publishedAt === publishedAt ? publicResult.page : undefined

  useEffect(() => {
    if (!open || !usePublicPage) return
    let cancelled = false
    function finish(result: Page | null) {
      if (!cancelled) setPublicResult({ publishedAt, page: result })
    }
    void readPublished(page.id).then(finish, () => finish(null))
    return () => {
      cancelled = true
    }
  }, [open, usePublicPage, page.id, publishedAt])

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent
        className="flex max-w-2xl flex-col gap-0 overflow-hidden p-0 sm:p-0"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          restoreFocus()
        }}
      >
        <div className="shrink-0 border-b border-slate-200 px-4 py-4 pr-12 sm:px-6 sm:pr-12">
          <DialogTitle className="text-lg font-semibold leading-tight">Preview changes</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-slate-600">
            {publishedAt
              ? 'Compare your current draft with the published page.'
              : 'Review the current draft before publishing.'}
          </DialogDescription>
        </div>
        <div
          role="region"
          aria-label="Change details"
          tabIndex={0}
          className="min-h-0 space-y-3 overflow-y-auto overscroll-contain bg-slate-50 p-4 focus-visible:ring-2 focus-visible:ring-indigo-300 focus-visible:ring-inset sm:px-6"
        >
          {statusError || (usePublicPage && publicPage === null) ? (
            <div
              role="status"
              className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
            >
              <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <p>The published version is unavailable. Reopen the preview to try again.</p>
            </div>
          ) : checking || (usePublicPage && publicPage === undefined) ? (
            <LoadingStatus
              className="flex justify-center py-8 text-sm text-slate-600"
              label="Loading published version…"
            />
          ) : (
            <ChangesList
              page={page}
              baseline={snapshot ?? (usePublicPage ? publicPage : undefined)}
              publicSnapshot={usePublicPage}
            />
          )}
        </div>
        <div className="flex shrink-0 justify-end border-t border-slate-200 px-4 py-3 sm:px-6">
          <Button type="button" variant="outline" className="h-8 px-3 text-xs" onClick={onClose}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
