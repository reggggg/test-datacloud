import { useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties } from 'react'
import * as Popover from '@radix-ui/react-popover'
import {
  Check,
  ChevronDown,
  CircleAlert,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  LayoutDashboard,
  LogOut,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import type { Layout } from 'react-grid-layout'
import { toast } from 'sonner'
import { LoadingStatus } from '../../components/LoadingStatus'
import { Button } from '../../components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '../../components/ui/alert-dialog'
import { Input } from '../../components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select'
import { errorMessage } from '../../lib/errors'
import { demo, supabase } from '../../lib/supabase'
import { routes } from '../../routes'
import {
  deletePage,
  duplicateDraft,
  listPages,
  newWidget,
  publicationContent,
  publishPage,
  recordPublishedSnapshot,
  savePage,
  sourceColumns,
  WidgetDataError,
  type Column,
  type Page,
  type Widget,
} from './data'
import { validateWidget, type WidgetErrors } from './validation'
import { GRID_COLUMNS, restoreWidget, restoreWidgetPositions } from './layout'
import { WidgetEditor } from './WidgetEditor'
import { WidgetGrid } from './WidgetGrid'
import { PublishChangesDialog } from './PublishChangesDialog'
import { canonical } from './pageChanges'
import { cleanupWidgetImages, PendingWidgetImages } from './images'
import { CustomerPulseSidebar } from '../psychographics/CustomerPulseSidebar'
import './widgets.css'

type Props = {
  userId?: string
  email?: string
  onExit: () => void
  signOutPending: boolean
}
type Confirmation =
  | { kind: 'discard'; next: Page }
  | { kind: 'publish' }
  | { kind: 'unpublish' }
  | { kind: 'delete-page'; title: string }
  | { kind: 'reset' }
  | { kind: 'reset-widget'; id: string; title: string }
  | { kind: 'remove'; id: string; title: string }

const minSettingsWidth = 300
const maxSettingsWidth = 560
const pageDateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

function PageDate({
  label,
  value,
  fallback,
}: {
  label: string
  value?: string | null
  fallback: string
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {value ? <time dateTime={value}>{pageDateFormat.format(new Date(value))}</time> : fallback}
      </dd>
    </div>
  )
}

const defaultPageTitle = 'Untitled page'

function newPage(): Page {
  return {
    id: crypto.randomUUID(),
    title: defaultPageTitle,
    content: { gridColumns: GRID_COLUMNS, widgets: [] },
  }
}

function settingsWidthLimit(handle: HTMLElement) {
  const workspace = handle.closest<HTMLElement>('.ws-workspace')
  return Math.min(maxSettingsWidth, (workspace?.clientWidth ?? maxSettingsWidth + 280) - 280)
}

async function withTimeout<T>(start: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      start(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('The request timed out. Check your connection and try again.'))
          controller.abort()
        }, 10000)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export default function WidgetStudio({ userId, email, onExit, signOutPending }: Props) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [pages, setPages] = useState<Page[]>([])
  const [page, setPage] = useState<Page | null>(null)
  const [pendingImages] = useState(() => new Map<string, Blob>())
  const [settingsWidth, setSettingsWidth] = useState(400)
  const [editorRevision, setEditorRevision] = useState(0)
  const [columns, setColumns] = useState<Column[]>([])
  const [selected, setSelected] = useState('')
  const [scrollRequest, setScrollRequest] = useState<{ widgetId: string } | null>(null)
  const [pendingAction, setPendingAction] = useState<
    'save' | 'publish' | 'unpublish' | 'delete' | 'duplicate' | null
  >(null)
  const busy = pendingAction !== null
  const [loading, setLoading] = useState(true)
  const [publication, setPublication] = useState<{ id: string; date?: string; error?: boolean }>()
  const [copied, setCopied] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [copying, setCopying] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [sourceAttempt, setSourceAttempt] = useState(0)
  const [sourceError, setSourceError] = useState('')
  const [sourcesLoading, setSourcesLoading] = useState(false)
  const [confirmation, setConfirmation] = useState<(Confirmation & { open: boolean }) | null>(null)
  const [validationTarget, setValidationTarget] = useState<{ id: string; revision: number } | null>(
    null,
  )
  const [widgetRequestError, setWidgetRequestError] = useState<{
    id: string
    errors: WidgetErrors
  } | null>(null)
  const pageActionsTrigger = useRef<HTMLButtonElement>(null)
  const confirmationReturnFocus = useRef<HTMLElement | null>(null)
  const draftRevision = useRef(0)
  const settingsDrag = useRef<{ startX: number; width: number } | null>(null)
  const widget = page?.content.widgets.find((item) => item.id === selected)
  const pageId = page?.id
  const savedPage = pages.find((item) => item.id === pageId)
  const dirty = useMemo(() => {
    if (!page) return false
    if (!savedPage) return page.title !== defaultPageTitle || page.content.widgets.length > 0
    return (
      page.title !== savedPage.title ||
      (page.content !== savedPage.content &&
        canonical(page.content) !== canonical(savedPage.content))
    )
  }, [page, savedPage])
  const pagePublication = publication?.id === pageId ? publication : undefined
  const publishedAt = pagePublication?.date ?? ''
  const published = Boolean(publishedAt)
  const publishedStatusError = pagePublication?.error
  const checkingPublication = !pagePublication && !demo
  const snapshot = savedPage?.published_snapshot
  const hasMatchingSnapshot = Boolean(
    snapshot && publishedAt && Date.parse(snapshot.published_at) === Date.parse(publishedAt),
  )
  const needsRepublish =
    published &&
    savedPage &&
    (!snapshot ||
      !hasMatchingSnapshot ||
      (savedPage.title !== snapshot.title ||
        canonical(publicationContent(savedPage.content)) !==
          canonical(publicationContent(snapshot.content))))
  const publishLabel = needsRepublish ? 'Republish page' : 'Publish page'
  const savingDraft = pendingAction === 'save'
  const publishingPage = pendingAction === 'publish'
  const publicationLabel = needsRepublish
    ? 'Republish needed'
    : published
      ? 'Published'
      : publishedStatusError || checkingPublication
        ? 'Page dates'
        : 'Draft'
  const changedWidgets = new Set(
    page?.content.widgets
      .filter((item) => {
        const saved = savedPage?.content.widgets.find((previous) => previous.id === item.id)
        return saved && canonical(item) !== canonical(saved)
      })
      .map((item) => item.id),
  )
  const hasLayoutChanges = Boolean(
    page &&
    savedPage &&
    page.content.widgets.some((item) => {
      const saved = savedPage.content.widgets.find((previous) => previous.id === item.id)
      return (
        saved &&
        !item.positionLocked &&
        (item.x !== saved.x || item.y !== saved.y || item.w !== saved.w || item.h !== saved.h)
      )
    }),
  )
  const needsChartSources = Boolean(widget && widget.type !== 'text')

  function updatePageParam(id: string | null) {
    if (searchParams.get('page') === id) return
    const next = new URLSearchParams(searchParams)
    if (id) next.set('page', id)
    else next.delete('page')
    setSearchParams(next, { replace: true })
  }

  const openInitialPage = useEffectEvent((existing: Page[]) => {
    const requested = searchParams.get('page')
    const match = existing.find((item) => item.id === requested)
    if (requested !== null && !match) updatePageParam(null)
    setPages(existing)
    setPage(match ?? existing[0] ?? newPage())
  })

  useEffect(() => {
    let active = true
    setLoading(true)
    withTimeout(listPages)
      .then((existing) => {
        if (active) openInitialPage(existing)
      })
      .catch((failure) => {
        if (active) toast.error(errorMessage(failure, 'Could not load Widget Studio.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [attempt])

  useEffect(() => {
    let active = true
    if (!needsChartSources) {
      setSourcesLoading(false)
      return
    }
    setSourcesLoading(true)
    setSourceError('')
    withTimeout(sourceColumns)
      .then((fields) => {
        if (active) setColumns(fields)
      })
      .catch((failure) => {
        if (active) setSourceError(errorMessage(failure, 'Could not load chart sources.'))
      })
      .finally(() => {
        if (active) setSourcesLoading(false)
      })
    return () => {
      active = false
    }
  }, [needsChartSources, sourceAttempt])

  useEffect(() => {
    if (!pageId || !supabase || demo) return
    let active = true
    supabase
      .from('widget_studio_published')
      .select('id,published_at')
      .eq('id', pageId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return
        setPublication({ id: pageId, date: data?.published_at, error: Boolean(error) })
        if (error) toast.warning('Could not check publication status')
      })
    return () => {
      active = false
    }
  }, [pageId])

  function change(next: Page) {
    draftRevision.current++
    setPage(next)
  }
  function setWidgets(widgets: Widget[]) {
    if (page) change({ ...page, content: { ...page.content, widgets } })
  }
  function updateWidget(id: string, update: Widget | ((current: Widget) => Widget)) {
    draftRevision.current++
    if (widgetRequestError?.id === id) setWidgetRequestError(null)
    setPage((current) => {
      if (!current || current.id !== pageId) return current
      return {
        ...current,
        content: {
          ...current.content,
          widgets: current.content.widgets.map((item) =>
            item.id === id ? (typeof update === 'function' ? update(item) : update) : item,
          ),
        },
      }
    })
  }
  function openConfirmation(next: Confirmation, active = document.activeElement) {
    confirmationReturnFocus.current =
      active instanceof HTMLElement && active.getAttribute('role') !== 'option'
        ? active
        : document.getElementById('ws-page-select')
    setConfirmation({ ...next, open: true })
  }
  function closeConfirmation() {
    setConfirmation((current) => current && { ...current, open: false })
  }
  function changePage(next: Page, saved = pages.some((item) => item.id === next.id)) {
    draftRevision.current++
    pendingImages.clear()
    updatePageParam(saved ? next.id : null)
    setPage(next)
    setSelected('')
    setScrollRequest(null)
    setValidationTarget(null)
    setWidgetRequestError(null)
  }
  function selectPage(next: Page) {
    if (dirty) {
      openConfirmation({ kind: 'discard', next })
      return
    }
    changePage(next)
  }
  function addPage() {
    selectPage(newPage())
  }
  function appendWidget(widget: Widget) {
    if (!page) return
    widget.y = page.content.widgets.reduce((bottom, item) => Math.max(bottom, item.y + item.h), 0)
    setWidgets([...page.content.widgets, widget])
    setSelected(widget.id)
    setScrollRequest({ widgetId: widget.id })
  }
  function addWidget() {
    appendWidget(newWidget())
  }
  function duplicateWidget(id: string) {
    const original = page?.content.widgets.find((item) => item.id === id)
    if (!original || busy) return
    appendWidget({
      ...structuredClone(original),
      id: crypto.randomUUID(),
      title: `${(original.title.trim() || 'Untitled widget').slice(0, 93)} (copy)`,
      positionLocked: undefined,
    })
  }
  async function duplicatePage() {
    if (!page || busy) return
    const revision = draftRevision.current
    setPendingAction('duplicate')
    try {
      const copy = await duplicateDraft(page, userId, pendingImages)
      const refreshed = await listPages().catch(() => [copy, ...pages])
      setPages(refreshed)
      const openCopy = !dirty && revision === draftRevision.current
      if (openCopy) changePage(refreshed.find((item) => item.id === copy.id) ?? copy, true)
      toast.success('Page duplicated', {
        description: openCopy ? copy.title : `${copy.title} is in the page picker.`,
      })
    } catch (failure) {
      toast.error(errorMessage(failure, 'Could not duplicate this page.'))
    } finally {
      setPendingAction(null)
    }
  }
  function moveWidgets(layout: Layout) {
    if (!page) return
    setWidgets(
      page.content.widgets.map((widget) => {
        const item = layout.find((position) => position.i === widget.id)
        return item &&
          (widget.x !== item.x || widget.y !== item.y || widget.w !== item.w || widget.h !== item.h)
          ? { ...widget, x: item.x, y: item.y, w: item.w, h: item.h }
          : widget
      }),
    )
  }
  async function save() {
    if (!page || busy || !dirty) return
    setPendingAction('save')
    try {
      await savePage(page, userId, pendingImages)
      updatePageParam(page.id)
      setPages(await listPages())
      try {
        if (userId && !demo) await cleanupWidgetImages(userId, page.id)
        toast.success('Draft saved')
      } catch {
        toast.warning('Draft saved', {
          description: 'Unused images could not be removed.',
        })
      }
    } catch (failure) {
      toast.error(errorMessage(failure, 'Could not save this page.'))
    } finally {
      setPendingAction(null)
    }
  }
  function requestPublish() {
    if (!page) return
    const { widgets } = publicationContent(page.content)
    if (!widgets.length) {
      toast.error(
        page.content.widgets.length
          ? 'Make at least one widget visible before publishing.'
          : 'Add at least one widget before publishing.',
      )
      return
    }
    if (!page.title.trim()) {
      toast.error('Give your page a title before publishing.')
      return
    }
    const invalid = widgets.find((item) => Object.keys(validateWidget(item)).length > 0)
    if (invalid) {
      toast.error('Check the highlighted fields in your widget before publishing.')
      setSelected(invalid.id)
      setValidationTarget((current) => ({ id: invalid.id, revision: (current?.revision ?? 0) + 1 }))
      return
    }
    setValidationTarget(null)
    setWidgetRequestError(null)
    openConfirmation({ kind: 'publish' })
  }
  async function publish() {
    if (!page || busy) return
    setPendingAction('publish')
    try {
      await savePage(page, userId, pendingImages)
      updatePageParam(page.id)
      setPages(await listPages())
      const publishedAt = await publishPage(page, userId)
      setPublication({ id: page.id, date: publishedAt })
      try {
        await recordPublishedSnapshot(page, publishedAt)
        setPages(await listPages())
      } catch {
        toast.warning('Page published', {
          description: 'The draft’s publish status could not be refreshed.',
        })
        return
      }
      try {
        if (userId) await cleanupWidgetImages(userId, page.id)
        toast.success('Page published', { description: 'Anyone with the link can view it.' })
      } catch {
        toast.warning('Page published', {
          description: 'Unused images could not be removed.',
        })
      }
    } catch (failure) {
      if (failure instanceof WidgetDataError) {
        setSelected(failure.widgetId)
        setWidgetRequestError({
          id: failure.widgetId,
          errors: { [failure.field]: failure.message },
        })
        toast.error('Check the highlighted chart data before publishing.')
      } else toast.error(errorMessage(failure, 'Could not publish this page.'))
    } finally {
      setPendingAction(null)
    }
  }
  async function unpublish() {
    if (!page || !supabase || busy) return
    setPendingAction('unpublish')
    try {
      const { error: failure } = await supabase
        .from('widget_studio_published')
        .delete()
        .eq('id', page.id)
      if (failure) throw failure
      setPublication({ id: page.id })
      try {
        if (userId) await cleanupWidgetImages(userId, page.id)
        toast.success('Page unpublished')
      } catch {
        toast.warning('Page unpublished', {
          description: 'Unused images could not be removed.',
        })
      }
    } catch (failure) {
      toast.error(errorMessage(failure, 'Could not unpublish this page.'))
    } finally {
      setPendingAction(null)
    }
  }
  async function removePage() {
    if (!savedPage || busy) return false
    const id = savedPage.id
    setPendingAction('delete')
    try {
      await deletePage(id, userId)
      const remaining = pages.filter((item) => item.id !== id)
      setPages(remaining)
      changePage(remaining[0] ?? newPage())
      confirmationReturnFocus.current = document.getElementById('ws-page-select')
      try {
        if (userId && !demo) await cleanupWidgetImages(userId, id)
        toast.success('Page deleted')
      } catch {
        toast.warning('Page deleted', { description: 'Unused images could not be removed.' })
      }
      return true
    } catch (failure) {
      toast.error(errorMessage(failure, 'Could not delete this page.'))
      return false
    } finally {
      setPendingAction(null)
    }
  }
  async function copyLink() {
    if (copying) return
    setCopying(true)
    try {
      await navigator.clipboard.writeText(publicUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Could not copy the link.')
    } finally {
      setCopying(false)
    }
  }
  async function confirmAction() {
    if (!confirmation?.open || busy) return
    if (confirmation.kind === 'discard') changePage(confirmation.next)
    if (confirmation.kind === 'publish') await publish()
    if (confirmation.kind === 'unpublish') await unpublish()
    if (confirmation.kind === 'delete-page' && !(await removePage())) return
    if (confirmation.kind === 'reset' && page && savedPage) {
      setWidgets(restoreWidgetPositions(page.content.widgets, savedPage.content.widgets))
      toast.success('Layout restored')
    }
    if (confirmation.kind === 'reset-widget' && page && savedPage) {
      const saved = savedPage.content.widgets.find((item) => item.id === confirmation.id)
      if (saved) {
        setWidgets(restoreWidget(page.content.widgets, saved))
        if (selected === saved.id) setEditorRevision((revision) => revision + 1)
        setWidgetRequestError(null)
        setValidationTarget(null)
        toast.success('Widget restored')
      }
    }
    if (confirmation.kind === 'remove' && page) {
      setWidgets(page.content.widgets.filter((item) => item.id !== confirmation.id))
      if (selected === confirmation.id) setSelected('')
    }
    closeConfirmation()
  }
  const dialogContent =
    confirmation?.kind === 'discard'
      ? {
          title: 'Discard unsaved changes?',
          description: 'Your changes to this draft will be lost if you switch pages.',
          action: 'Discard changes',
          destructive: true,
        }
      : confirmation?.kind === 'publish'
        ? {
            title: needsRepublish ? 'Republish this page?' : 'Publish this page?',
            description:
              'Anyone with the link can view this page and its chart data. Publishing saves a snapshot of the current chart values.',
            action: publishLabel,
            destructive: false,
          }
        : confirmation?.kind === 'unpublish'
          ? {
              title: 'Unpublish this page?',
              description: 'Its public link will stop working until you publish the page again.',
              action: 'Unpublish page',
              destructive: true,
            }
          : confirmation?.kind === 'reset'
            ? {
                title: 'Reset widget positions?',
                description:
                  'Restore unlocked widgets to their last saved positions and sizes. Locked widgets stay in place.',
                action: 'Reset positions',
                destructive: false,
              }
            : confirmation?.kind === 'reset-widget'
              ? {
                  title: 'Reset this widget?',
                  description: `Restore the last saved settings for “${confirmation.title || 'Untitled widget'}”. Locked positions stay in place.`,
                  action: 'Reset widget',
                  destructive: false,
                }
              : confirmation?.kind === 'remove'
                ? {
                    title: 'Remove this widget?',
                    description: `“${confirmation.title || 'Untitled widget'}” will be removed from this page. Save the draft to keep this change.`,
                    action: 'Remove widget',
                    destructive: true,
                  }
                : confirmation?.kind === 'delete-page' && {
                    title: 'Delete this page?',
                    description: `“${confirmation.title || 'Untitled page'}” and its widgets will be permanently deleted. If the page is published, its public link will stop working.`,
                    action: 'Delete page',
                    destructive: true,
                  }
  const publicUrl = page ? new URL(`/p/${page.id}`, window.location.origin).href : ''

  return (
    <div className="ws-app">
      <CustomerPulseSidebar />
      <main className="ws-main">
        <header className="ws-top">
          <div>
            <Link to={routes.home}>Workspaces</Link>
            <span>/</span>
            <Link to={routes.customerPulse}>CustomerPulse</Link>
            <span>/</span>
            <strong>Widget Studio</strong>
          </div>
          <div>
            {email && <span className="ws-email">{email}</span>}
            <Button
              variant="ghost"
              className="ws-top-signout min-h-0"
              onClick={onExit}
              loading={signOutPending}
            >
              {!signOutPending && <LogOut size={15} />}{' '}
              {demo ? 'Exit demo' : signOutPending ? 'Signing out…' : 'Sign out'}
            </Button>
          </div>
        </header>
        <div className="ws-content">
          <div className="ws-page-header">
            <div>
              <div className="ws-overline">YOUR CREATIVE WORKSPACE</div>
              <h1>
                Widget Studio <span>✳</span>
              </h1>
              <p>Build a page that brings your data to life.</p>
            </div>
            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label="Page actions"
            >
              <Button
                variant="outline"
                className="ws-save-draft border-slate-200 px-3 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                onClick={() => void save()}
                disabled={busy || !dirty}
                loading={savingDraft}
              >
                {!savingDraft && <Save size={15} aria-hidden="true" />}
                {savingDraft ? 'Saving…' : 'Save draft'}
              </Button>
              <div className="ws-actions">
                {!demo && (
                  <Button
                    className="ws-primary ws-publish-button"
                    onClick={requestPublish}
                    disabled={busy || !page}
                    loading={publishingPage}
                  >
                    {!publishingPage && <ExternalLink size={15} aria-hidden="true" />}
                    {publishingPage ? 'Publishing…' : publishLabel}
                  </Button>
                )}
                <Popover.Root>
                  <Popover.Trigger asChild>
                    <Button
                      ref={pageActionsTrigger}
                      className="ws-primary ws-actions-trigger aria-disabled:opacity-55"
                      aria-label="More page actions"
                      title="More page actions"
                      disabled={!page}
                      aria-disabled={busy || undefined}
                      loading={pendingAction === 'duplicate'}
                      onClick={(event) => {
                        if (busy) event.preventDefault()
                      }}
                    >
                      {pendingAction !== 'duplicate' && (
                        <ChevronDown size={16} aria-hidden="true" />
                      )}
                    </Button>
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content
                      aria-label="More page actions"
                      align="end"
                      sideOffset={6}
                      className="z-50 w-40 rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
                      onCloseAutoFocus={(event) => {
                        if (confirmationReturnFocus.current === pageActionsTrigger.current) {
                          event.preventDefault()
                        }
                      }}
                    >
                      <Popover.Close asChild>
                        <Button
                          variant="ghost"
                          className="ws-page-action"
                          onClick={() => {
                            confirmationReturnFocus.current = pageActionsTrigger.current
                            setPreviewOpen(true)
                          }}
                        >
                          <Eye size={15} aria-hidden="true" /> Preview changes
                        </Button>
                      </Popover.Close>
                      <Popover.Close asChild>
                        <Button
                          variant="ghost"
                          className="ws-page-action"
                          onClick={() => void duplicatePage()}
                        >
                          <Copy size={15} aria-hidden="true" /> Duplicate page
                        </Button>
                      </Popover.Close>
                      {published && (
                        <Popover.Close asChild>
                          <Button
                            variant="ghost"
                            className="ws-page-action"
                            onClick={() =>
                              openConfirmation({ kind: 'unpublish' }, pageActionsTrigger.current)
                            }
                          >
                            <EyeOff size={15} aria-hidden="true" /> Unpublish
                          </Button>
                        </Popover.Close>
                      )}
                      {savedPage && (
                        <div className="mt-1 border-t border-slate-100 pt-1">
                          <Popover.Close asChild>
                            <Button
                              variant="ghost"
                              className="ws-page-action ws-page-action-destructive"
                              onClick={() =>
                                openConfirmation(
                                  { kind: 'delete-page', title: savedPage.title },
                                  pageActionsTrigger.current,
                                )
                              }
                            >
                              <Trash2 size={15} aria-hidden="true" /> Delete page
                            </Button>
                          </Popover.Close>
                        </div>
                      )}
                    </Popover.Content>
                  </Popover.Portal>
                </Popover.Root>
              </div>
            </div>
          </div>
          {loading ? (
            <LoadingStatus className="ws-loading" label="Loading your studio…" />
          ) : !page ? (
            <div className="ws-error">
              Unable to open the studio.{' '}
              <button className="ws-retry" onClick={() => setAttempt((value) => value + 1)}>
                Try again
              </button>
            </div>
          ) : (
            <>
              <div className="ws-toolbar">
                <div>
                  <label htmlFor="ws-page-select">PAGE</label>
                  <div className="ws-page-picker">
                    <Select
                      value={savedPage?.id ?? ''}
                      disabled={busy}
                      onValueChange={(value) => {
                        const next = pages.find((item) => item.id === value)
                        if (next) selectPage(next)
                      }}
                    >
                      <SelectTrigger id="ws-page-select">
                        <SelectValue placeholder="New page" />
                      </SelectTrigger>
                      <SelectContent>
                        {pages.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            {item.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      variant="outline"
                      size="icon"
                      disabled={busy}
                      onClick={addPage}
                      aria-label="Create new page"
                    >
                      <Plus size={16} />
                    </Button>
                  </div>
                </div>
                <label className="ws-title-field">
                  PAGE TITLE
                  <Input
                    value={page.title}
                    onChange={(e) => change({ ...page, title: e.target.value })}
                    maxLength={100}
                  />
                </label>
                <div className="ws-publication">
                  <span className="ws-status" role="status" data-dirty={dirty || undefined}>
                    <i aria-hidden="true" />
                    {dirty ? 'Unsaved changes' : 'All changes saved'}
                  </span>
                  {savedPage && (
                    <div className="ws-published">
                      <Popover.Root>
                        <Popover.Trigger asChild>
                          <Button
                            variant="ghost"
                            className="ws-publish-badge"
                            data-tone={needsRepublish ? 'pending' : published ? 'published' : 'draft'}
                            aria-label={`${publicationLabel}, show page dates`}
                          >
                            {needsRepublish && <CircleAlert size={13} aria-hidden="true" />}
                            {published && !needsRepublish && <Check size={13} aria-hidden="true" />}
                            <span role="status">{publicationLabel}</span>
                            <ChevronDown size={12} aria-hidden="true" />
                          </Button>
                        </Popover.Trigger>
                        <Popover.Portal>
                          <Popover.Content
                            aria-label="Page dates"
                            align="end"
                            sideOffset={6}
                            className="z-50 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-lg"
                          >
                            <dl className="ws-page-dates">
                              <PageDate
                                label="Created"
                                value={savedPage.created_at}
                                fallback="Unknown"
                              />
                              <PageDate
                                label="Draft last saved"
                                value={savedPage.updated_at}
                                fallback="Unknown"
                              />
                              <PageDate
                                label="Published"
                                value={publishedAt}
                                fallback={
                                  publishedStatusError
                                    ? 'Unavailable'
                                    : checkingPublication
                                      ? 'Checking…'
                                      : 'Not published'
                                }
                              />
                            </dl>
                          </Popover.Content>
                        </Popover.Portal>
                      </Popover.Root>
                      {published && (
                        <>
                          <a
                            className="ws-published-action"
                            href={publicUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <ExternalLink size={14} />
                            Open
                          </a>
                          <Button
                            variant="ghost"
                            className="ws-published-action"
                            onClick={() => void copyLink()}
                            loading={copying}
                          >
                            {!copying && <Copy size={14} />}
                            {copying ? 'Copying…' : copied ? 'Copied' : 'Copy link'}
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <PendingWidgetImages.Provider value={pendingImages}>
                <div
                  className={`ws-workspace ${widget ? 'ws-with-editor' : ''}`}
                  style={{ '--ws-settings-width': `${settingsWidth}px` } as CSSProperties}
                >
                  <section className="ws-canvas">
                    <div className="ws-canvas-head">
                      <div>
                        <span className="ws-overline">YOUR CANVAS</span>
                        <h2>Page layout</h2>
                        <p>Drag to rearrange. Resize from any corner.</p>
                      </div>
                      <div className="ws-canvas-actions">
                        <Button
                          variant="outline"
                          className="ws-reset"
                          onClick={() => openConfirmation({ kind: 'reset' })}
                          disabled={!hasLayoutChanges || busy}
                        >
                          <RotateCcw size={15} /> Reset positions
                        </Button>
                        <button className="ws-add" onClick={addWidget}>
                          <Plus size={16} /> Add widget
                        </button>
                      </div>
                    </div>
                    {page.content.widgets.length ? (
                      <WidgetGrid
                        widgets={page.content.widgets}
                        editing
                        selected={selected}
                        scrollRequest={scrollRequest}
                        changedWidgets={changedWidgets}
                        onReset={(id, trigger) =>
                          openConfirmation(
                            {
                              kind: 'reset-widget',
                              id,
                              title: page.content.widgets.find((item) => item.id === id)?.title || '',
                            },
                            trigger,
                          )
                        }
                        onSelect={setSelected}
                        onToggleLock={(id) =>
                          updateWidget(id, (current) => ({
                            ...current,
                            positionLocked: current.positionLocked ? undefined : true,
                          }))
                        }
                        onDuplicate={duplicateWidget}
                        onDelete={(id, trigger) =>
                          openConfirmation(
                            {
                              kind: 'remove',
                              id,
                              title: page.content.widgets.find((item) => item.id === id)?.title || '',
                            },
                            trigger,
                          )
                        }
                        onLayout={moveWidgets}
                      />
                    ) : (
                      <div className="ws-empty">
                        <div>
                          <LayoutDashboard size={27} />
                        </div>
                        <h3>A blank canvas, full of possibility</h3>
                        <p>Add your first widget to start building your page.</p>
                        <button className="ws-add" onClick={addWidget}>
                          <Plus size={16} /> Add your first widget
                        </button>
                      </div>
                    )}
                  </section>
                  {widget && (
                    <div className="ws-editor-panel">
                      <WidgetEditor
                        key={`${widget.id}-${editorRevision}`}
                        widget={widget}
                        pageId={page.id}
                        userId={userId}
                        columns={columns}
                        sourcesLoading={sourcesLoading}
                        sourceError={sourceError}
                        onRetrySources={() => setSourceAttempt((value) => value + 1)}
                        validationRevision={
                          validationTarget?.id === widget.id ? validationTarget.revision : 0
                        }
                        externalErrors={
                          widgetRequestError?.id === widget.id ? widgetRequestError.errors : {}
                        }
                        onChange={(update) => updateWidget(widget.id, update)}
                        onShowWidget={() => setScrollRequest({ widgetId: widget.id })}
                        onClose={() => setSelected('')}
                      />
                      <div
                        className="ws-editor-resize"
                        role="separator"
                        aria-orientation="vertical"
                        aria-label="Resize widget settings"
                        aria-valuemin={minSettingsWidth}
                        aria-valuemax={maxSettingsWidth}
                        aria-valuenow={settingsWidth}
                        tabIndex={0}
                        onPointerDown={(event) => {
                          if (event.button !== 0) return
                          const panel = event.currentTarget.parentElement
                          if (!panel) return
                          event.currentTarget.setPointerCapture(event.pointerId)
                          settingsDrag.current = { startX: event.clientX, width: panel.offsetWidth }
                        }}
                        onPointerMove={(event) => {
                          const drag = settingsDrag.current
                          if (!drag || !event.currentTarget.hasPointerCapture(event.pointerId))
                            return
                          const max = settingsWidthLimit(event.currentTarget)
                          setSettingsWidth(
                            Math.min(
                              max,
                              Math.max(minSettingsWidth, drag.width + event.clientX - drag.startX),
                            ),
                          )
                        }}
                        onLostPointerCapture={() => {
                          settingsDrag.current = null
                        }}
                        onKeyDown={(event) => {
                          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
                            return
                          event.preventDefault()
                          const max = settingsWidthLimit(event.currentTarget)
                          const width =
                            event.currentTarget.parentElement?.offsetWidth ?? settingsWidth
                          const next =
                            event.key === 'Home'
                              ? minSettingsWidth
                              : event.key === 'End'
                                ? max
                                : width + (event.key === 'ArrowLeft' ? -20 : 20)
                          setSettingsWidth(Math.min(max, Math.max(minSettingsWidth, next)))
                        }}
                      />
                    </div>
                  )}
                </div>
              </PendingWidgetImages.Provider>
              <div className="ws-bottom-note">
                {demo
                  ? 'Demo drafts are stored in this browser. Sign in to publish.'
                  : 'Your draft is private. Published pages are visible to anyone with the link.'}
              </div>
            </>
          )}
        </div>
      </main>
      {page && (
        <PublishChangesDialog
          key={page.id}
          open={previewOpen}
          page={page}
          publishedAt={publishedAt}
          checking={checkingPublication && Boolean(savedPage)}
          statusError={Boolean(publishedStatusError)}
          snapshot={hasMatchingSnapshot ? snapshot : undefined}
          onClose={() => setPreviewOpen(false)}
          restoreFocus={() => {
            confirmationReturnFocus.current = null
            pageActionsTrigger.current?.focus()
          }}
        />
      )}
      <AlertDialog
        open={confirmation?.open ?? false}
        onOpenChange={(open) => {
          if (!open && !busy) closeConfirmation()
        }}
      >
        {dialogContent && (
          <AlertDialogContent
            onCloseAutoFocus={(event) => {
              const target = confirmationReturnFocus.current
              confirmationReturnFocus.current = null
              if (target?.isConnected) {
                event.preventDefault()
                target.focus()
              }
            }}
          >
            <AlertDialogTitle>{dialogContent.title}</AlertDialogTitle>
            <AlertDialogDescription>{dialogContent.description}</AlertDialogDescription>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <AlertDialogCancel asChild>
                <Button variant="outline" disabled={busy}>
                  Cancel
                </Button>
              </AlertDialogCancel>
              <AlertDialogAction asChild>
                <Button
                  className={
                    dialogContent.destructive
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'bg-indigo-600 text-white hover:bg-indigo-700'
                  }
                  loading={busy}
                  onClick={(event) => {
                    event.preventDefault()
                    void confirmAction()
                  }}
                >
                  {pendingAction === 'publish'
                    ? 'Publishing…'
                    : pendingAction === 'unpublish'
                      ? 'Unpublishing…'
                      : pendingAction === 'delete'
                        ? 'Deleting…'
                        : dialogContent.action}
                </Button>
              </AlertDialogAction>
            </div>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </div>
  )
}
