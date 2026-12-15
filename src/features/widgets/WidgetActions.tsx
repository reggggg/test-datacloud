import { useEffect, useRef, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { Copy, Ellipsis, EllipsisVertical, LoaderCircle, Maximize, RotateCcw, Table2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../components/ui/dialog'
import { errorMessage } from '../../lib/errors'
import { readSourceTable, type SourceTable, type Widget } from './data'
import { WidgetCard } from './WidgetCard'

type DataDialog = typeof import('./WidgetDataTable').default

export function WidgetActions({
  widget,
  fullscreenOnly = false,
  onDuplicate,
  onDelete,
  onReset,
}: {
  widget: Widget
  fullscreenOnly?: boolean
  onDuplicate?: () => void
  onDelete?: (trigger: HTMLButtonElement | null) => void
  onReset?: (trigger: HTMLButtonElement | null) => void
}) {
  const [loading, setLoading] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [dialog, setDialog] = useState<{ Component: DataDialog; table: SourceTable } | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const movingFocus = useRef(false)
  const request = useRef<AbortController | null>(null)
  const title = widget.title.trim() || 'Untitled widget'
  const MenuIcon = fullscreenOnly ? EllipsisVertical : Ellipsis

  useEffect(() => () => {
    request.current?.abort()
    request.current = null
  }, [])

  async function openTable() {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    try {
      const [module, table] = await Promise.all([
        import('./WidgetDataTable'),
        readSourceTable(widget, controller.signal),
      ])
      if (!controller.signal.aborted) setDialog({ Component: module.default, table })
    } catch (error) {
      if (!controller.signal.aborted) toast.error(errorMessage(error, 'Could not load source data.'))
      controller.abort()
    } finally {
      if (request.current === controller) {
        request.current = null
        setLoading(false)
      }
    }
  }

  return (
    <>
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button
            ref={trigger}
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 min-h-0 shrink-0"
            aria-label={`More actions for ${title}`}
            aria-busy={loading || undefined}
            title="More widget actions"
          >
            {loading ? (
              <LoaderCircle size={16} className="loading-spinner" aria-hidden="true" />
            ) : (
              <MenuIcon size={17} aria-hidden="true" />
            )}
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="end"
            sideOffset={6}
            aria-label="Widget actions"
            className="z-50 w-40 rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
            onCloseAutoFocus={(event) => {
              if (movingFocus.current) event.preventDefault()
              movingFocus.current = false
            }}
          >
            <Popover.Close asChild>
              <Button
                variant="ghost"
                className="ws-page-action"
                onClick={() => {
                  movingFocus.current = true
                  setFullscreen(true)
                }}
              >
                <Maximize size={15} aria-hidden="true" /> Full screen
              </Button>
            </Popover.Close>
            {!fullscreenOnly && widget.type !== 'text' && widget.source.table && (
              <Popover.Close asChild>
                <Button
                  variant="ghost"
                  className="ws-page-action"
                  disabled={loading}
                  onClick={() => void openTable()}
                >
                  <Table2 size={15} aria-hidden="true" /> View data
                </Button>
              </Popover.Close>
            )}
            {!fullscreenOnly && onDuplicate && (
              <Popover.Close asChild>
                <Button variant="ghost" className="ws-page-action" onClick={onDuplicate}>
                  <Copy size={15} aria-hidden="true" /> Duplicate
                </Button>
              </Popover.Close>
            )}
            {!fullscreenOnly && onReset && (
              <Popover.Close asChild>
                <Button
                  variant="ghost"
                  className="ws-page-action"
                  onClick={() => {
                    movingFocus.current = true
                    onReset(trigger.current)
                  }}
                >
                  <RotateCcw size={15} aria-hidden="true" /> Reset widget
                </Button>
              </Popover.Close>
            )}
            {!fullscreenOnly && onDelete && (
              <div className="mt-1 border-t border-slate-100 pt-1">
                <Popover.Close asChild>
                  <Button
                    variant="ghost"
                    className="ws-page-action ws-page-action-destructive"
                    onClick={() => {
                      movingFocus.current = true
                      onDelete(trigger.current)
                    }}
                  >
                    <Trash2 size={15} aria-hidden="true" /> Delete
                  </Button>
                </Popover.Close>
              </div>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <Dialog open={fullscreen} onOpenChange={setFullscreen}>
        <DialogContent
          className="flex h-dvh max-h-none w-dvw max-w-none flex-col overflow-hidden rounded-none border-0 px-4 pt-12 sm:px-8 sm:pt-12"
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            trigger.current?.focus()
          }}
        >
          <DialogTitle className="sr-only">{title}</DialogTitle>
          <DialogDescription className="sr-only">Full-screen widget preview</DialogDescription>
          <WidgetCard widget={widget} />
        </DialogContent>
      </Dialog>
      {dialog && (
        <dialog.Component
          title={title}
          table={dialog.table}
          onClose={() => setDialog(null)}
          restoreFocus={() => trigger.current?.focus()}
        />
      )}
    </>
  )
}
